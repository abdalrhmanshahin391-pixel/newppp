"""Turn router: decide what a finished learner turn needs before the model runs.

Most turns go straight to the language model. A few short ones do not need it, and
sending them there is what produced the bad replies: "خلص" read as "summarise" (Uzyra
re-explained), a bare "إيه" after "نكمل ولا نغيّر الموضوع؟" read as "continue", and
"أمم…" answered as if it were a request.

The router sits between the user aggregator and the model. For each finished turn it:

- "stop": Uzyra says one short, human acknowledgement and goes quiet. No model call.
- "hold": the learner is only thinking ("أمم…", "استنى"). Uzyra says nothing and waits.
- "speak": a bare "yes" to a question that offered options. Uzyra asks "أي واحد: …؟".
- "ui": a first hello (scripted greeting) or a spoken command for the words list ("افتحي القائمة", "حوليهم فلاش كارد"). The page
  does the work; Uzyra says one short line and the model is not asked.
- "pass": everything else goes to the model, with a short note about what the learner's
  turn meant (see RitaSessionState.dialogue_state).

Modes (env RITA_ROUTER_MODE): `on` (default), `shadow` (decide and log only, never change
what happens), `off` (pass-through). Any error inside the router lets the turn through
unchanged, so a router bug can never leave Uzyra silent.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from enum import StrEnum
from typing import Callable

from loguru import logger
from pipecat.frames.frames import Frame, LLMContextFrame, TTSSpeakFrame
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor
from pipecat.processors.frameworks.rtvi import RTVIServerMessageFrame

from rita_dialogue_acts import Act, Awaiting, Question, Reading, classify, clarify_choice
from rita_lesson_voice import LessonVoice
from rita_pause_note import (
    is_repeat,
    joined_line,
    same_line,
    with_long_pause_note,
    with_pause_note,
)
from rita_dialect import greeting_for, is_greeting
from rita_state import RitaSessionState
from rita_ui_commands import UiAction, UiCommand, read_ui_command


class RouterMode(StrEnum):
    ON = "on"
    SHADOW = "shadow"
    OFF = "off"


class Action(StrEnum):
    PASS = "pass"
    STOP = "stop"
    HOLD = "hold"
    SPEAK = "speak"
    UI = "ui"


def router_mode() -> RouterMode:
    raw = os.getenv("RITA_ROUTER_MODE", "on").strip().casefold()
    try:
        return RouterMode(raw)
    except ValueError:
        return RouterMode.ON


def stop_ack_enabled() -> bool:
    return os.getenv("RITA_STOP_ACK", "say").strip().casefold() != "silent"


# One neutral acknowledgement: repeated stop commands must not restart or elaborate.
ACKS = {
    "ar": ("تمام.",),
    "en": ("Okay.",),
    "de": ("Okay.",),
}

# After this many unanswered "which one?" questions, stop asking and let the model pick.
MAX_CLARIFICATIONS = 2


# What Uzyra says after a list command. The page shows the real result on screen.
UI_SAYS = {
    "open": {"ar": "تفضل.", "en": "Here it is.", "de": "Bitte."},
    "choose": {
        "ar": "اختار الموضوع من الشاشة.",
        "en": "Choose the subject on the screen.",
        "de": "Wähl das Thema auf dem Bildschirm.",
    },
    "done": {"ar": "تمام، شوف الشاشة.", "en": "Okay, check the screen.", "de": "Okay, schau auf den Bildschirm."},
    "empty": {
        "ar": "القائمة لسا فاضية.",
        "en": "The list is still empty.",
        "de": "Die Liste ist noch leer.",
    },
}


@dataclass(frozen=True)
class Decision:
    action: Action
    reading: Reading
    say: str | None = None
    command: UiCommand | None = None


def decide(text: str, state: RitaSessionState, *, language: str, ack: bool = True) -> Decision:
    """Pure decision for one finished learner turn (the state is read, never changed)."""

    reading = classify(text, awaiting=state.awaiting)
    act = reading.act
    lang = language if language in ACKS else "ar"

    # A plain hello as the very first turn gets a vetted greeting (and no model call).
    if (
        is_greeting(text)
        and not state.greeted
        and state.assistant_turns == 0
        and len(state.recent_user_turns) <= 1
    ):
        return Decision(Action.UI, reading, greeting_for(text, lang))

    command = read_ui_command(text)
    if command is not None:
        # A count of 0 is known-empty; None means the page has not said, so act anyway.
        empty = state.learning_count == 0
        if command.action == UiAction.OPEN_LIST:
            return Decision(Action.UI, reading, UI_SAYS["open"][lang], command)
        if empty:
            return Decision(Action.UI, reading, UI_SAYS["empty"][lang])  # nothing to send
        key = "done" if command.hint else "choose"
        return Decision(Action.UI, reading, UI_SAYS[key][lang], command)

    if act == Act.STOP:
        phrases = ACKS[lang]
        # The state has already counted this stop when the router prepared the turn.
        say = phrases[max(state.stop_count - 1, 0) % len(phrases)] if ack else None
        return Decision(Action.STOP, reading, say)
    if act in (Act.HESITATION, Act.WAIT):
        return Decision(Action.HOLD, reading)
    if (
        act == Act.YES
        and state.awaiting == Awaiting.CHOICE
        and len(state.options) >= 2
        and state.clarification_count < MAX_CLARIFICATIONS
    ):
        question = Question(state.last_question, Awaiting.CHOICE, state.options)
        return Decision(Action.SPEAK, reading, clarify_choice(question, lang))
    return Decision(Action.PASS, reading)


def last_user_text(frame: LLMContextFrame) -> str | None:
    messages = frame.context.get_messages()
    if not messages:
        return None
    last = messages[-1]
    if last.get("role") != "user":
        return None
    content = last.get("content")
    return content if isinstance(content, str) else None


class RitaTurnRouter(FrameProcessor):
    """Pipecat processor: place it between the user aggregator and the LLM service."""

    def __init__(
        self,
        *,
        state: RitaSessionState,
        prepare_turn: Callable[[str], None],
        language_of_turn: Callable[[], str],
        mode: RouterMode | None = None,
        ack: bool | None = None,
        session_id: str = "",
        trace_id: str = "",
        turn_id: Callable[[], int] | None = None,
        lesson: LessonVoice | None = None,
        raw: bool = False,
        **kwargs,
    ):
        super().__init__(**kwargs)
        #: free conversation: every turn goes to the model as it is; the router never answers itself
        self._raw = raw
        self._state = state
        self._prepare_turn = prepare_turn
        self._language_of_turn = language_of_turn
        self.mode = mode or router_mode()
        self._ack = stop_ack_enabled() if ack is None else ack
        self._session_id = session_id
        self._trace_id = trace_id
        self._turn_id = turn_id or (lambda: 0)
        # A lesson with exercises: turns are read against the website's current step first.
        self._lesson = lesson
        # The user aggregator normally sends every committed context here once. A
        # confirmed interruption can race the final transcript in Pipecat 0.0.105;
        # bot.py uses this monotonic marker to retry only a context that never
        # reached the router, without duplicating an ordinary model call.
        self.last_routed_context_size = 0
        #: what the router did with the last committed turn (pass, speak, stop, hold, ui)
        self.last_action: str | None = None
        #: free talk: the committed line that may be unfinished, waiting for its context frame
        self._pause_line: str | None = None
        #: free talk: that line stopped mid-sentence and stayed quiet (the long-pause note)
        self._pause_long = False
        #: free talk: the learner went on before Uzyra's answer was heard; join the next line
        self._join_pending = False
        #: free talk: the next context frame is Uzyra helping after a quiet spell, not a new turn
        self._rerun_pending = False
        #: free talk: told whether a joined line was the learner saying the same line again
        #: (bot.py: a repeat means Uzyra was too slow, going on means she was too early)
        self.on_join: Callable[[bool], None] | None = None

    def note_maybe_unfinished(self, line: str, *, long_pause: bool = False) -> None:
        """Free talk: the next context frame with this line gets the hidden pause note."""
        self._pause_line = line
        self._pause_long = long_pause

    def join_next_with_previous(self) -> None:
        """Free talk: the learner's next line continues the one before it (nothing was heard)."""
        self._join_pending = True

    def forget_join(self) -> None:
        """A request from the page comes next: it is its own line, never joined to the last one."""
        self._join_pending = False

    def rerun_without_new_turn(self) -> None:
        """Free talk: the next context frame repeats the last line (Uzyra helps after a quiet spell)."""
        self._rerun_pending = True

    def _join_lines(self, messages: list[dict], text: str) -> str:
        """Join the learner's last two lines into one when nothing of Uzyra's came between them."""
        self._join_pending = False
        if len(messages) < 2:
            return text
        earlier = messages[-2]
        if earlier.get("role") != "user" or not isinstance(earlier.get("content"), str):
            return text
        repeat = is_repeat(earlier["content"], text)
        joined = joined_line(earlier["content"], text)
        earlier["content"] = joined
        messages.pop()
        if self.on_join is not None:
            try:
                self.on_join(repeat)
            except Exception as error:  # noqa: BLE001 - a report must never stop the turn
                logger.bind(error=repr(error)).warning("Uzyra join callback failed")
        return joined

    async def _send_lesson_signal(self, route, text: str) -> None:
        """Tells the website what the turn meant for the lesson; the website's engine decides."""
        logger.bind(
            session_id=self._session_id or None,
            turn_id=self._turn_id() or None,
            signal=route.signal,
            to_model=route.to_model,
            word_count=len(text.split()),
        ).info("Uzyra lesson signal")
        await self.push_frame(
            RTVIServerMessageFrame(
                data={
                    "type": "rita-lesson-signal",
                    "revision": self._lesson.step.get("revision") if self._lesson else None,
                    "signal": route.signal,
                    "value": route.value,
                }
            )
        )

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if (
            direction != FrameDirection.DOWNSTREAM
            or not isinstance(frame, LLMContextFrame)
            or self.mode == RouterMode.OFF
        ):
            await self.push_frame(frame, direction)
            return
        text: str | None = None
        prepared = False
        try:
            text = last_user_text(frame)
            if text is None:
                await self.push_frame(frame, direction)
                return
            self.last_routed_context_size = len(frame.context.get_messages())
            if self._raw:
                messages = frame.context.get_messages()
                rerun, self._rerun_pending = self._rerun_pending, False
                if not rerun:
                    self._prepare_turn(text)  # the state and the voice's language only; no prompt
                pause_line, self._pause_line = self._pause_line, None
                long_pause, self._pause_long = self._pause_long, False
                noted = same_line(pause_line, text)
                if self._join_pending and not rerun:
                    # The learner went on before Uzyra's answer was heard: one line, as they said it.
                    text = self._join_lines(messages, text)
                if noted:
                    # The model reads the note; the page and the history on the site never see it.
                    messages[-1]["content"] = (
                        with_long_pause_note(text) if long_pause else with_pause_note(text)
                    )
                self.last_action = "pass"
                await self.push_frame(frame, direction)
                return
            if self.mode == RouterMode.ON:
                # One place updates the state and the system prompt, before the model reads it.
                self._prepare_turn(text)
                prepared = True
            route = (
                self._lesson.route(text)
                if self._lesson is not None and self.mode == RouterMode.ON
                else None
            )
            if route is not None:
                await self._send_lesson_signal(route, text)
                if route.to_model:
                    await self.push_frame(frame, direction)
                return
            decision = decide(
                text, self._state, language=self._language_of_turn(), ack=self._ack
            )
            self.last_action = decision.action.value
        except Exception as error:  # a router bug must never silence Uzyra
            logger.bind(error=repr(error)).warning("Uzyra router failed; passing the turn through")
            if self.mode == RouterMode.ON and text is not None and not prepared:
                try:
                    self._prepare_turn(text)
                except Exception as inner:
                    logger.bind(error=repr(inner)).warning("Uzyra could not prepare the turn")
            await self.push_frame(frame, direction)
            return

        logger.bind(
            session_id=self._session_id or None,
            trace_id=self._trace_id or None,
            turn_id=self._turn_id() or None,
            mode=self.mode.value,
            action=decision.action.value,
            reading=str(decision.reading),
            awaiting=self._state.awaiting.value,
            word_count=len(text.split()),
            character_count=len(text),
        ).info("Uzyra router decision")

        if self.mode == RouterMode.ON and decision.reading.act in {
            Act.COMPLAINT,
            Act.SIMPLIFY,
            Act.CORRECTION,
        }:
            # Privacy-safe product evidence: classification only, never transcript text.
            await self.push_frame(
                RTVIServerMessageFrame(
                    data={
                        "type": "rita-dialogue-act",
                        "act": decision.reading.act.value,
                        "action": decision.action.value,
                        "wordCount": len(text.split()),
                    }
                )
            )

        if self.mode == RouterMode.SHADOW or decision.action == Action.PASS:
            await self.push_frame(frame, direction)
            return
        if decision.action == Action.SPEAK:
            self._state.clarification_count += 1
        if decision.action == Action.UI and decision.command is None and is_greeting(text):
            self._state.greeted = True
        if decision.action == Action.UI and decision.command is not None:
            # The page opens the list or saves the words; it reports the real result on screen.
            await self.push_frame(
                RTVIServerMessageFrame(
                    data={
                        "type": "rita-ui",
                        "action": decision.command.action.value,
                        "target": decision.command.target,
                        "hint": decision.command.hint,
                    }
                )
            )
        if decision.say:
            # TTSSpeakFrame bypasses the LLM text callbacks. Tell the page the
            # exact intended line so audio and chat remain one atomic response.
            await self.push_frame(
                RTVIServerMessageFrame(
                    data={"type": "rita-spoken-text", "text": decision.say}
                )
            )
            await self.push_frame(TTSSpeakFrame(decision.say, append_to_context=True))
        # STOP, HOLD, SPEAK and UI never reach the model.
