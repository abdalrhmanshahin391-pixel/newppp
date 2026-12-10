"""Uzywa says she is listening only once she can hear (Dec 2026).

Pipecat answers the browser's client-ready with bot-ready at once, and the website opens the
microphone on bot-ready. But the speech recogniser (Soniox) opens its socket only after the bot
has joined the Daily room, and audio sent before that socket is open is dropped: a learner who
spoke as soon as «بسمعك…» showed lost their first two or three seconds.

The gate holds bot-ready until the whole pipeline has started (its StartFrame reached the end, so
every service, Soniox included, has connected) and the learner's microphone is being captured.
Past a bounded wait it sends bot-ready anyway, as before, so a slow step never hangs a call.

Since Dec 2026 "captured" means heard: the page keeps the microphone on from the moment the call
connects (turning it on only at bot-ready took a second or two to reach the worker, while the page
already said «بسمعك…», and its first noise was sometimes read as a word). The learner's audio is
counted as it arrives (RitaListenGate, rita_listen_gate.py) and dropped until bot-ready: nothing
said before Uzywa can listen is transcribed. Once a quarter second of it has arrived, the path is
proven end to end; bot-ready goes out, the gate opens, and Uzywa greets the learner.
"""

from __future__ import annotations

import asyncio
import time
from typing import Any, Awaitable, Callable

READY_GATE_TIMEOUT_SECS = 10.0
#: How much of the learner's audio must have arrived before Uzywa says she is listening.
LEARNER_AUDIO_SECS = 0.25


class ReadyGate:
    """The two things bot-ready waits for, set by the pipeline's own events."""

    def __init__(
        self,
        timeout_secs: float = READY_GATE_TIMEOUT_SECS,
        audio_secs: float = LEARNER_AUDIO_SECS,
    ) -> None:
        self.pipeline_started = asyncio.Event()
        self.learner_audio = asyncio.Event()
        self.timeout_secs = timeout_secs
        self.audio_secs = audio_secs
        #: The learner's audio goes on to the recogniser (set when bot-ready is sent).
        self.open = False
        self._heard_secs = 0.0

    def heard(self, seconds: float) -> None:
        """Some of the learner's audio arrived (counted once the pipeline has started)."""
        if self.learner_audio.is_set() or not self.pipeline_started.is_set():
            return
        self._heard_secs += max(0.0, seconds)
        if self._heard_secs >= self.audio_secs:
            self.learner_audio.set()

    async def wait(self) -> tuple[bool, float]:
        """Wait for both (at most the timeout). Returns (both happened, milliseconds waited)."""
        started = time.perf_counter()
        try:
            await asyncio.wait_for(
                asyncio.gather(self.pipeline_started.wait(), self.learner_audio.wait()),
                self.timeout_secs,
            )
            ready = True
        except asyncio.TimeoutError:
            ready = False
        return ready, round((time.perf_counter() - started) * 1000, 2)

    def missing(self) -> list[str]:
        """What has not happened yet (for the log when the wait runs out)."""
        return [
            name
            for name, event in (
                ("pipeline_started", self.pipeline_started),
                ("learner_audio", self.learner_audio),
            )
            if not event.is_set()
        ]


def install_ready_gate(
    rtvi: Any,
    gate: ReadyGate,
    on_released: Callable[[bool, float, list[str]], None] | None = None,
    on_listening: Callable[[], Awaitable[None]] | None = None,
) -> None:
    """Make `rtvi.set_bot_ready` wait for the gate first.

    Pipecat's PipelineTask calls `rtvi.set_bot_ready()` from its own client-ready handler, which
    runs in a task of its own, so waiting here holds nothing else in the pipeline. Every call
    still sends its bot-ready (a later one finds the gate already open). The learner's audio is let
    through just before the first bot-ready, and `on_listening` (Uzywa's greeting) runs once,
    right after it.
    """
    original = rtvi.set_bot_ready
    greeted = False

    async def set_bot_ready_when_listening(about: Any = None) -> None:
        nonlocal greeted
        ready, waited_ms = await gate.wait()
        if on_released is not None:
            on_released(ready, waited_ms, gate.missing())
        gate.open = True
        await original(about=about)
        if on_listening is not None and not greeted:
            greeted = True
            await on_listening()

    rtvi.set_bot_ready = set_bot_ready_when_listening
