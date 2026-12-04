"""Listen while thinking: Uzyra's answer waits a moment if the learner starts again (Dec 2026).

Once the learner's turn is committed Uzyra starts on her answer at once; the model and the voice
need most of a second before her first sound. A learner who only took a breath often starts again
in that second. Pipecat then interrupts the unheard answer, but only once the recogniser has words,
a few hundred milliseconds after the voice: her first syllables could land on top of theirs.

This processor sits between the voice and the transport output. From the commit until her answer
is first heard, a voice from the learner (VAD) holds her audio for up to `hold_secs`: real words
become a new turn in that time and the held answer is dropped unheard; a cough or a noise lets it
play, a fraction of a second late. Nothing changes once she is audible (the interruption gate,
rita_interruption.py, decides then).

It also reports two moments to the worker: `on_resumed` when the learner went on before any of the
answer was heard (the commit was too early: the turn policy learns from it, and in a free
conversation the two lines become one), and `on_heard` when an answer became audible.
"""

from __future__ import annotations

import asyncio
import os
from collections.abc import Awaitable, Callable
from typing import Any

from loguru import logger
from pipecat.frames.frames import (
    CancelFrame,
    EndFrame,
    Frame,
    InterruptionFrame,
    SystemFrame,
    TTSAudioRawFrame,
    UserStartedSpeakingFrame,
    UserStoppedSpeakingFrame,
    VADUserStartedSpeakingFrame,
)
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor

DEFAULT_HOLD_SECS = 0.6
MAX_HOLD_SECS = 1.0

Callback = Callable[[], Awaitable[None]]


def thinking_hold_secs(body: dict[str, Any], patience: float) -> float:
    """How long a voice holds Uzyra's first audio; 0 when patience is off (the old behaviour)."""

    if patience <= 0:
        return 0.0
    raw = body.get("thinkingHoldSecs", os.getenv("RITA_THINKING_HOLD_SECS"))
    try:
        value = float(raw) if raw not in (None, "") else DEFAULT_HOLD_SECS
    except (TypeError, ValueError):
        return DEFAULT_HOLD_SECS
    return min(MAX_HOLD_SECS, max(0.0, value))


class RitaThinkingHold(FrameProcessor):
    """Place right after the TTS service, before `transport.output()`."""

    def __init__(
        self,
        *,
        hold_secs: float = DEFAULT_HOLD_SECS,
        on_resumed: Callback | None = None,
        on_heard: Callback | None = None,
        **kwargs,
    ):
        super().__init__(**kwargs)
        self._hold_secs = hold_secs
        self._on_resumed = on_resumed
        self._on_heard = on_heard
        #: a turn was committed and none of the answer to it has been heard yet
        self._awaiting = False
        self._holding = False
        self._held: list[Frame] = []
        self._hold_task: asyncio.Task | None = None
        #: answers held, and answers dropped unheard because the learner went on (counts only)
        self.holds = 0
        self.resumes = 0

    @property
    def awaiting_answer(self) -> bool:
        return self._awaiting

    async def _notify(self, callback: Callback | None) -> None:
        if callback is None:
            return
        try:
            await callback()
        except Exception as error:  # noqa: BLE001 - a report must never stop the audio
            logger.bind(error=repr(error)).warning("Uzyra thinking hold callback failed")

    async def _cancel_timer(self) -> None:
        task, self._hold_task = self._hold_task, None
        if task is not None and task is not asyncio.current_task():
            await self.cancel_task(task)

    async def _drop(self) -> None:
        self._held = []
        self._holding = False
        await self._cancel_timer()

    async def _release(self) -> None:
        """Let the held frames go, in order (frames that arrive meanwhile join the queue)."""
        while self._holding and self._held:
            frame = self._held.pop(0)
            await self._pass_down(frame)
        self._holding = False
        self._hold_task = None

    async def _hold_then_release(self) -> None:
        try:
            await asyncio.sleep(self._hold_secs)
        except asyncio.CancelledError:
            return
        await self._release()

    async def _pass_down(self, frame: Frame) -> None:
        if isinstance(frame, TTSAudioRawFrame) and self._awaiting:
            self._awaiting = False
            await self._notify(self._on_heard)
        await self.push_frame(frame, FrameDirection.DOWNSTREAM)

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if direction != FrameDirection.DOWNSTREAM:
            await self.push_frame(frame, direction)
            return
        if isinstance(frame, UserStoppedSpeakingFrame):
            self._awaiting = True  # a new answer is on its way
        elif isinstance(frame, UserStartedSpeakingFrame):
            if self._awaiting:
                # The learner went on before any of the answer was heard.
                self._awaiting = False
                self.resumes += 1
                await self._notify(self._on_resumed)
        elif isinstance(frame, VADUserStartedSpeakingFrame):
            if self._awaiting and self._hold_secs > 0 and not self._holding:
                self._holding = True
                self.holds += 1
                self._hold_task = self.create_task(
                    self._hold_then_release(), f"{self}::_hold_then_release"
                )
        elif isinstance(frame, (InterruptionFrame, CancelFrame)):
            await self._drop()
        elif isinstance(frame, EndFrame):
            await self._cancel_timer()
            await self._release()
        elif not isinstance(frame, SystemFrame):
            if self._holding:
                self._held.append(frame)
                return
            await self._pass_down(frame)
            return
        await self.push_frame(frame, direction)
