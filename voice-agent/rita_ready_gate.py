"""Uzyra says she is listening only once she can hear (Dec 2026).

Pipecat answers the browser's client-ready with bot-ready at once, and the website opens the
microphone on bot-ready. But the speech recogniser (Soniox) opens its socket only after the bot
has joined the Daily room, and audio sent before that socket is open is dropped: a learner who
spoke as soon as «بسمعك…» showed lost their first two or three seconds.

The gate holds bot-ready until the whole pipeline has started (its StartFrame reached the end, so
every service, Soniox included, has connected) and the learner's microphone is being captured.
Past a bounded wait it sends bot-ready anyway, as before, so a slow step never hangs a call.
"""

from __future__ import annotations

import asyncio
import time
from typing import Any, Callable

READY_GATE_TIMEOUT_SECS = 10.0


class ReadyGate:
    """The two things bot-ready waits for, set by the pipeline's own events."""

    def __init__(self, timeout_secs: float = READY_GATE_TIMEOUT_SECS) -> None:
        self.pipeline_started = asyncio.Event()
        self.learner_audio = asyncio.Event()
        self.timeout_secs = timeout_secs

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
) -> None:
    """Make `rtvi.set_bot_ready` wait for the gate first.

    Pipecat's PipelineTask calls `rtvi.set_bot_ready()` from its own client-ready handler, which
    runs in a task of its own, so waiting here holds nothing else in the pipeline. Every call
    still sends its bot-ready (a later one finds the gate already open).
    """
    original = rtvi.set_bot_ready

    async def set_bot_ready_when_listening(about: Any = None) -> None:
        ready, waited_ms = await gate.wait()
        if on_released is not None:
            on_released(ready, waited_ms, gate.missing())
        await original(about=about)

    rtvi.set_bot_ready = set_bot_ready_when_listening
