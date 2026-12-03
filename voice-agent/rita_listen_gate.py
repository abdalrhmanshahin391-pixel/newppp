"""The learner's audio waits at the door until Uzyra says she is listening (Dec 2026).

The page keeps the microphone on from the moment the call connects, so the learner's audio reaches
the worker before bot-ready. This processor sits right after the transport's input: until the
ready gate opens (rita_ready_gate.py) it counts that audio, which proves the path from the
microphone to the worker, and drops it, so nothing said before «بسمعك…» (or the noise of a
microphone starting) is transcribed. From bot-ready on, every frame passes as before.
"""

from __future__ import annotations

from pipecat.frames.frames import Frame, InputAudioRawFrame
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor

from rita_ready_gate import ReadyGate


def audio_seconds(frame: InputAudioRawFrame) -> float:
    """How long one frame of audio lasts."""
    rate = frame.sample_rate * max(1, frame.num_channels)
    return len(frame.audio) / (2 * rate) if rate else 0.0


class RitaListenGate(FrameProcessor):
    """Drops the learner's audio until bot-ready, counting it for the ready gate."""

    def __init__(self, gate: ReadyGate, **kwargs) -> None:
        super().__init__(**kwargs)
        self._gate = gate

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if (
            not self._gate.open
            and direction == FrameDirection.DOWNSTREAM
            and isinstance(frame, InputAudioRawFrame)
        ):
            self._gate.heard(audio_seconds(frame))
            return
        await self.push_frame(frame, direction)
