"""End-of-turn policy: the voice decides how fast Uzywa answers, the words decide how patient she is.

Smart Turn is audio-only and can answer INCOMPLETE for a finished question. When that happens a
short, bounded commit for complete-looking final transcripts keeps the answer quick (the "quick",
"period", "short_phrase" and "unpunctuated" paths). New speech cancels any pending commit.

Patience (Dec 2026). A learner who stopped mid-sentence to breathe or to find a word ("People are
free to." … "vote") used to be cut off by the controller's fixed 1.5 s timer, and Uzywa then said
"Looks like you didn't finish" over their next words. Now:

- A turn whose words hang (it ends on "to", "that", "the", "because", «إنو», «عشان» …) or on a
  thinking sound ("um", «أمم») waits up to `patience_secs` (3.5 s), even when Smart Turn says the
  voice is done ("patience" path). See rita_completeness.ending_of.
- Any other turn Smart Turn still hears as unfinished waits the old 1.5 s, now owned here ("net"
  path), so the controller's own timer is only an outer safety net (OUTER_TIMEOUT_SECS).
- TurnRhythm learns this learner's pauses during the call (they resume after a pause, or start
  again before Uzywa's answer is heard) and lengthens the waits that are not a question, within
  bounds; it shrinks back when turns end cleanly.

RITA_TURN_PATIENCE=off (or `turnPatience: false` in the start body) restores the previous
behaviour exactly: no patience or net path, no learned rhythm and the 1.5 s controller timer.
"""

from __future__ import annotations

import asyncio
import os
import time
from dataclasses import dataclass
from typing import Any

from loguru import logger
from pipecat.frames.frames import (
    InterimTranscriptionFrame,
    TranscriptionFrame,
    VADUserStartedSpeakingFrame,
)
from pipecat.turns.user_stop import TurnAnalyzerUserTurnStopStrategy

from rita_completeness import (
    Ending,
    ending_of,
    looks_complete,
    looks_complete_short_unpunctuated,
    looks_complete_unpunctuated,
    thinking_sound_count,
)

DEFAULT_BOUNDED_COMMIT_SECS = 0.3
MIN_BOUNDED_COMMIT_SECS = 0.3
MAX_BOUNDED_COMMIT_SECS = 1.2
# A turn that ends on a plain full stop is often only a breath (Soniox stops at every pause), so it
# waits longer than a question or an exclamation. 0 restores the old single short wait.
DEFAULT_PERIOD_COMMIT_SECS = 0.9
MIN_PERIOD_COMMIT_SECS = 0.5
MAX_PERIOD_COMMIT_SECS = 1.4
# Extra wait once the learner has shown they search for words ("um", "äh", "أمم").
SLOW_SPEAKER_EXTRA_SECS = 0.3
SLOW_SPEAKER_THINKING_SOUNDS = 2
DEFAULT_UNPUNCTUATED_COMMIT_SECS = 0.9
MIN_UNPUNCTUATED_COMMIT_SECS = 0.6
MAX_UNPUNCTUATED_COMMIT_SECS = 1.4

# Patience for a turn that stops mid-sentence or on a thinking sound.
DEFAULT_PATIENCE_SECS = 3.5
MIN_PATIENCE_SECS = 2.0
MAX_PATIENCE_SECS = 5.0
# The voice still sounds unfinished but the words do not hang: the controller's old 1.5 s timer.
NET_SECS = 1.5
MAX_NET_SECS = 2.5
# A plain full stop or a finished-looking line without a mark, after the learner's rhythm is added.
MAX_RHYTHM_COMMIT_SECS = 2.0
# With patience on, the controller's inactivity timer is only an outer net, above every wait here.
OUTER_TIMEOUT_SECS = MAX_PATIENCE_SECS + 1.5
LEGACY_TIMEOUT_SECS = 1.5
# Only waits at least this long teach the rhythm anything when the learner resumes during them.
MIN_LEARNING_WAIT_SECS = 0.8

#: Endings that keep the turn open for the patience wait.
HOLDING_ENDINGS = frozenset({Ending.HANGING, Ending.THINKING})


def adaptive_unpunctuated_secs(text: str, configured: float) -> float:
    """Keep short complete turns fast; give only long clauses extra continuation room."""

    word_count = len((text or "").split())
    if word_count <= 5:
        return min(configured, 0.45)
    if word_count <= 10:
        return min(configured, 0.65)
    return min(configured, 0.85)


def bounded_wait_secs(text: str, quick_secs: float, period_secs: float, thinking_sounds: int = 0) -> float:
    """How long to wait before committing a complete-looking turn.

    Questions, exclamations and one-word commands ("وقفي.", "Stop.") keep the quick wait. A turn
    that ends on a plain full stop waits `period_secs`, and a little longer for a learner who has
    shown that they search for words. `period_secs` <= 0 means the quick wait for everything.
    """

    cleaned = (text or "").strip()
    if period_secs <= 0 or cleaned.endswith(("?", "؟", "!")):
        return quick_secs
    if len(cleaned.split()) < 2:
        return quick_secs
    wait = max(quick_secs, period_secs)
    if thinking_sounds >= SLOW_SPEAKER_THINKING_SOUNDS:
        wait += SLOW_SPEAKER_EXTRA_SECS
    return wait


def period_commit_secs(body: dict[str, Any]) -> float:
    """Seconds a turn ending on a plain full stop waits before it is committed; 0 disables."""

    raw = body.get("periodCommitSecs", os.getenv("RITA_PERIOD_COMMIT_SECS"))
    try:
        value = float(raw) if raw not in (None, "") else DEFAULT_PERIOD_COMMIT_SECS
    except (TypeError, ValueError):
        return DEFAULT_PERIOD_COMMIT_SECS
    if value <= 0:
        return 0.0
    return min(MAX_PERIOD_COMMIT_SECS, max(MIN_PERIOD_COMMIT_SECS, value))


def bounded_commit_secs(body: dict[str, Any]) -> float:
    """Seconds to wait before committing a complete-looking turn; 0 disables the bounded commit."""

    raw = body.get("boundedCommitSecs", os.getenv("RITA_BOUNDED_COMMIT_SECS"))
    try:
        value = float(raw) if raw not in (None, "") else DEFAULT_BOUNDED_COMMIT_SECS
    except (TypeError, ValueError):
        return DEFAULT_BOUNDED_COMMIT_SECS
    if value <= 0:
        return 0.0
    return min(MAX_BOUNDED_COMMIT_SECS, max(MIN_BOUNDED_COMMIT_SECS, value))


def unpunctuated_commit_secs(body: dict[str, Any]) -> float:
    """Seconds to wait before committing a finished-looking turn that has no closing mark; 0 disables."""

    raw = body.get("unpunctuatedCommitSecs", os.getenv("RITA_UNPUNCTUATED_COMMIT_SECS"))
    try:
        value = float(raw) if raw not in (None, "") else DEFAULT_UNPUNCTUATED_COMMIT_SECS
    except (TypeError, ValueError):
        return DEFAULT_UNPUNCTUATED_COMMIT_SECS
    if value <= 0:
        return 0.0
    return min(MAX_UNPUNCTUATED_COMMIT_SECS, max(MIN_UNPUNCTUATED_COMMIT_SECS, value))


def patience_secs(body: dict[str, Any]) -> float:
    """How long a turn that stops mid-sentence waits; 0 turns patience off (the old behaviour).

    `RITA_TURN_PATIENCE=off` or `turnPatience: false` switch it off; `RITA_PATIENCE_SECS` or
    `patienceSecs` set the wait, kept between 2 and 5 seconds.
    """

    switch = body.get("turnPatience", os.getenv("RITA_TURN_PATIENCE", "on"))
    if switch is False or str(switch).strip().casefold() in {"off", "false", "0", "no"}:
        return 0.0
    raw = body.get("patienceSecs", os.getenv("RITA_PATIENCE_SECS"))
    try:
        value = float(raw) if raw not in (None, "") else DEFAULT_PATIENCE_SECS
    except (TypeError, ValueError):
        return DEFAULT_PATIENCE_SECS
    if value <= 0:
        return 0.0
    return min(MAX_PATIENCE_SECS, max(MIN_PATIENCE_SECS, value))


def controller_timeout_secs(patience: float) -> float:
    """The controller's inactivity timer: an outer net with patience on, the old 1.5 s without."""

    return OUTER_TIMEOUT_SECS if patience > 0 else LEGACY_TIMEOUT_SECS


@dataclass
class TurnRhythm:
    """How this learner pauses, learned during one call.

    `extra` seconds are added to every wait that is not a question or Smart Turn's own "done". It
    grows when Uzywa was too early: the learner went on before her answer was heard (`cut_in`), or
    resumed late in a long wait (`resumed_after`). It shrinks after a run of turns whose answers were
    heard without the learner going on (`clean_turn`), and at once when the learner said the same
    line again because no answer came (`too_slow`).
    """

    extra: float = 0.0
    clean_turns: int = 0

    CUT_IN_STEP = 0.35
    NEAR_MISS_STEP = 0.15
    NEAR_MISS_SHARE = 0.6
    DECAY_STEP = 0.1
    CLEAN_TURNS_TO_DECAY = 4
    MAX_EXTRA = 1.5

    def cut_in(self) -> None:
        """The learner went on before Uzywa's answer was heard: the commit was too early."""
        self.extra = min(self.MAX_EXTRA, round(self.extra + self.CUT_IN_STEP, 3))
        self.clean_turns = 0

    def too_slow(self) -> None:
        """The learner said the same line again: no answer came in time, so wait less."""
        self.extra = max(0.0, round(self.extra - self.CUT_IN_STEP, 3))
        self.clean_turns = 0

    def resumed_after(self, paused_secs: float, planned_secs: float | None) -> None:
        """The learner spoke again `paused_secs` into a wait of `planned_secs`."""
        if not planned_secs or planned_secs < MIN_LEARNING_WAIT_SECS:
            return
        if paused_secs >= self.NEAR_MISS_SHARE * planned_secs:
            self.extra = min(self.MAX_EXTRA, round(self.extra + self.NEAR_MISS_STEP, 3))
            self.clean_turns = 0

    def clean_turn(self) -> None:
        """Uzywa's answer was heard and the learner had not gone on."""
        self.clean_turns += 1
        if self.clean_turns >= self.CLEAN_TURNS_TO_DECAY:
            self.clean_turns = 0
            self.extra = max(0.0, round(self.extra - self.DECAY_STEP, 3))


def patience_wait_secs(patience: float, rhythm: TurnRhythm) -> float:
    """The wait for a turn that stops mid-sentence or on a thinking sound."""

    return min(MAX_PATIENCE_SECS, patience + rhythm.extra)


def net_wait_secs(rhythm: TurnRhythm) -> float:
    """The wait for a turn the voice still hears as unfinished, when the words do not hang."""

    return min(MAX_NET_SECS, NET_SECS + rhythm.extra)


def with_rhythm(wait: float, rhythm: TurnRhythm) -> float:
    """A plain full stop or an unpunctuated finished line, lengthened by the learner's rhythm."""

    if rhythm.extra <= 0:
        return wait
    return min(max(wait, MAX_RHYTHM_COMMIT_SECS), wait + rhythm.extra)


class RitaBoundedTurnStopStrategy(TurnAnalyzerUserTurnStopStrategy):
    """Smart Turn plus short commits for complete-looking turns and patience for unfinished ones."""

    def __init__(
        self,
        *,
        turn_analyzer,
        bounded_secs: float,
        unpunctuated_secs: float = 0.0,
        period_secs: float = 0.0,
        patience_secs: float = 0.0,
        rhythm: TurnRhythm | None = None,
        **kwargs,
    ):
        super().__init__(turn_analyzer=turn_analyzer, **kwargs)
        self._bounded_secs = bounded_secs
        self._unpunctuated_secs = unpunctuated_secs
        self._period_secs = period_secs
        #: 0: patience is off and everything below behaves as before Dec 2026
        self._patience_secs = patience_secs
        #: this learner's pauses, learned during the call (bot.py reports cut-ins and clean turns)
        self.rhythm = rhythm or TurnRhythm()
        #: thinking sounds heard in this session; a slow speaker gets a longer wait
        self._thinking_sounds = 0
        self._bounded_task: asyncio.Task | None = None
        self._bounded_fired = False
        #: every final segment of the turn so far (Soniox closes one at each pause)
        self._turn_text = ""
        #: Smart Turn's probability that the voice finished, from the last pause (None: unknown)
        self._voice_probability: float | None = None
        #: the pending commit's wait and when it was planned, for learning the rhythm
        self._planned_secs: float | None = None
        self._planned_at: float | None = None
        self._planned_path: str | None = None
        self._planned_text: str | None = None
        #: smart_complete | bounded_complete_commit (a controller timeout never reaches this class)
        self.last_stop_reason: str | None = None
        #: which path decided the last turn: smart | quick | period | short_phrase | unpunctuated |
        #: net | patience
        self.last_stop_path: str | None = None
        #: how long that path waited, in ms (None for the audio-only Smart Turn decision)
        self.last_wait_ms: int | None = None
        #: how many times the learner resumed speaking while a commit was pending, for the last turn
        self.last_resume_count: int = 0
        #: how the last turn's words ended (hanging | thinking | open) and Smart Turn's probability
        self.last_ending: str | None = None
        self.last_voice_probability: float | None = None
        #: the learned rhythm's extra wait when the last turn was committed, in ms
        self.last_extra_ms: int | None = None
        #: since the voice last started: a final segment came in, and words heard after it are
        #: still unfinished (an interim). Both decide whether the pause's words are all in.
        self._final_since_voice = False
        self._interim_after_final = False
        self._resume_count = 0
        self._fired_path: str | None = None
        self._fired_wait_ms: int | None = None

    @property
    def patience_on(self) -> bool:
        return self._patience_secs > 0

    async def _cancel_bounded(self) -> None:
        task, self._bounded_task = self._bounded_task, None
        self._planned_secs = self._planned_at = None
        self._planned_path = self._planned_text = None
        if task is not None:
            await self.task_manager.cancel_task(task)

    async def reset(self):
        await self._cancel_bounded()
        self._bounded_fired = False
        self._turn_text = ""
        self._voice_probability = None
        self._final_since_voice = self._interim_after_final = False
        await super().reset()

    async def cleanup(self):
        await self._cancel_bounded()
        await super().cleanup()

    def _ending(self) -> Ending:
        if not self.patience_on:
            return Ending.OPEN
        return ending_of(self._turn_text or self._text, self._voice_probability)

    async def _handle_prediction_result(self, result):
        probability = getattr(result, "probability", None)
        if isinstance(probability, (int, float)):
            self._voice_probability = float(probability)
        await super()._handle_prediction_result(result)

    async def process_frame(self, frame):
        if isinstance(frame, InterimTranscriptionFrame) and (frame.text or "").strip():
            self._interim_after_final = True
        await super().process_frame(frame)

    @property
    def _words_all_in(self) -> bool:
        """The recogniser closed this pause's words already, with nothing heard after them."""
        return self._final_since_voice and not self._interim_after_final

    async def _handle_vad_user_started_speaking(self, frame: VADUserStartedSpeakingFrame):
        # The learner kept talking: whatever was about to be committed is no longer the end.
        if self._bounded_task is not None:
            self._resume_count += 1
            if self.patience_on and self._planned_at is not None:
                self.rhythm.resumed_after(time.monotonic() - self._planned_at, self._planned_secs)
        await self._cancel_bounded()
        self._bounded_fired = False
        self._voice_probability = None
        self._final_since_voice = self._interim_after_final = False
        await super()._handle_vad_user_started_speaking(frame)

    async def _handle_vad_user_stopped_speaking(self, frame):
        await super()._handle_vad_user_stopped_speaking(frame)
        # The words of this pause may already be in (the recogniser closed the segment before the
        # voice stopped): decide on them now, as if they had just arrived, so a finished question
        # still gets the quick wait. Otherwise the turn so far decides the net until they come, so a
        # sound the recogniser drops still ends in time (the controller's timer is only an outer net).
        if self.patience_on and self._text and not self._vad_user_speaking:
            if self._turn_complete and self._ending() not in HOLDING_ENDINGS:
                return  # Smart Turn heard a finished voice: the base class commits
            if self._words_all_in:
                await self._plan_commit(self._text)
            else:
                await self._plan_net()

    async def _handle_transcription(self, frame: TranscriptionFrame):
        if frame.finalized and frame.text.strip():
            self._turn_text = f"{self._turn_text} {frame.text.strip()}".strip()[-600:]
            self._final_since_voice, self._interim_after_final = True, False
        await super()._handle_transcription(frame)
        if frame.finalized:
            self._thinking_sounds += thinking_sound_count(frame.text)
        if not frame.finalized or self._vad_user_speaking or not self._text:
            return  # still talking, or the turn was just committed (reset)
        if self._turn_complete and self._ending() not in HOLDING_ENDINGS:
            return  # Smart Turn heard a finished voice: the base class commits (or awaits the STT)
        await self._plan_commit(frame.text)

    async def _plan_commit(self, text: str) -> None:
        """Plan the commit of a pause whose words are in: patience, a short wait, or the net."""
        if self._ending() in HOLDING_ENDINGS:
            # The words stop mid-sentence: wait for the rest even if the voice sounded done.
            if not self._planned("patience", text):
                await self._schedule(
                    text, patience_wait_secs(self._patience_secs, self.rhythm), "patience"
                )
            return
        if self._bounded_secs > 0 and looks_complete(text):
            wait = bounded_wait_secs(text, self._bounded_secs, self._period_secs, self._thinking_sounds)
            path = "period" if wait > self._bounded_secs else "quick"
            if path == "period" and self.patience_on:
                wait = with_rhythm(wait, self.rhythm)
            await self._schedule(text, wait, path)
        elif self._bounded_secs > 0 and looks_complete_short_unpunctuated(text):
            # Greetings such as "ألو مرحبا" or «مرحبا كيف حالك» are complete turns even when the
            # recogniser omits punctuation. Commit through the same cancellable
            # path so resumed speech still wins safely.
            await self._schedule(text, self._bounded_secs, "short_phrase")
        elif self._unpunctuated_secs > 0 and looks_complete_unpunctuated(text):
            # No closing mark, but it reads as a finished sentence: wait a little less than the 1.5 s net.
            wait = adaptive_unpunctuated_secs(text, self._unpunctuated_secs)
            if self.patience_on:
                wait = with_rhythm(wait, self.rhythm)
            await self._schedule(text, wait, "unpunctuated")
        elif self.patience_on:
            await self._plan_net()

    async def _plan_net(self) -> None:
        """The safety net while the voice sounds unfinished: patience if the words hang, else 1.5 s."""
        if self._ending() in HOLDING_ENDINGS:
            await self._schedule(self._text, patience_wait_secs(self._patience_secs, self.rhythm), "patience")
        else:
            await self._schedule(self._text, net_wait_secs(self.rhythm), "net")

    def _planned(self, path: str, text: str) -> bool:
        """That commit is already pending (Smart Turn's "done" was just held for it)."""
        return self._bounded_task is not None and (self._planned_path, self._planned_text) == (path, text)

    async def _schedule(self, text: str, secs: float, path: str) -> None:
        await self._cancel_bounded()
        self._planned_secs, self._planned_at = secs, time.monotonic()
        self._planned_path, self._planned_text = path, text
        self._bounded_task = self.task_manager.create_task(
            self._bounded_commit(text, secs, path), f"{self}::_bounded_commit"
        )

    async def _bounded_commit(
        self, text: str, secs: float | None = None, path: str = "quick"
    ) -> None:
        wait = self._bounded_secs if secs is None else secs
        try:
            await asyncio.sleep(wait)
        except asyncio.CancelledError:
            return
        self._bounded_task = None
        self._planned_secs = self._planned_at = None
        self._planned_path = self._planned_text = None
        if self._vad_user_speaking or self._text != text:
            return
        if self._turn_complete and not self.patience_on:
            return  # without patience, unchanged: Smart Turn's own decision already ran
        self._turn_complete = True
        self._bounded_fired = True
        self._fired_path = path
        self._fired_wait_ms = round(wait * 1000)
        await self._maybe_trigger_user_turn_stopped()

    async def _maybe_trigger_user_turn_stopped(self):
        if not (self._text and self._turn_complete):
            return
        if not self._bounded_fired and self._ending() in HOLDING_ENDINGS:
            # Smart Turn (or its own silence limit) says done, but the words stop mid-sentence:
            # the patience commit decides. Plan it if nothing is pending yet.
            if self._bounded_task is None:
                await self._schedule(
                    self._text, patience_wait_secs(self._patience_secs, self.rhythm), "patience"
                )
            return
        if self._transcript_finalized or self._timeout_task is None:
            self.last_stop_reason = (
                "bounded_complete_commit" if self._bounded_fired else "smart_complete"
            )
            self.last_stop_path = self._fired_path if self._bounded_fired else "smart"
            self.last_wait_ms = self._fired_wait_ms if self._bounded_fired else None
            self.last_resume_count, self._resume_count = self._resume_count, 0
            self.last_ending = self._ending().value if self.patience_on else None
            self.last_voice_probability = self._voice_probability
            self.last_extra_ms = round(self.rhythm.extra * 1000) if self.patience_on else None
            self._fired_path = self._fired_wait_ms = None
            logger.bind(stop_reason=self.last_stop_reason).info(
                "Uzywa turn stop reason={} path={} wait_ms={} resumed={} word_count={} ending={} "
                "voice={} extra_ms={}",
                self.last_stop_reason,
                self.last_stop_path,
                self.last_wait_ms,
                self.last_resume_count,
                len(self._text.split()),
                self.last_ending,
                None if self._voice_probability is None else round(self._voice_probability, 2),
                self.last_extra_ms,
            )
        await super()._maybe_trigger_user_turn_stopped()
