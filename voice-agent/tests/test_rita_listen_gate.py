"""The learner's audio waits until Uzyra is listening, and is counted meanwhile (rita_listen_gate.py)."""

import asyncio
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pipecat.frames.frames import InputAudioRawFrame, TextFrame  # noqa: E402
from pipecat.tests.utils import run_test  # noqa: E402

from rita_listen_gate import RitaListenGate, audio_seconds  # noqa: E402
from rita_ready_gate import ReadyGate  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


def audio(ms: int) -> InputAudioRawFrame:
    """`ms` milliseconds of 16 kHz mono silence."""
    return InputAudioRawFrame(audio=b"\x00\x00" * (16 * ms), sample_rate=16_000, num_channels=1)


class ListenGateTests(unittest.TestCase):
    def test_a_frames_length(self):
        self.assertAlmostEqual(audio_seconds(audio(20)), 0.02)

    def test_audio_before_bot_ready_is_counted_and_dropped(self):
        async def scenario():
            gate = ReadyGate()
            gate.pipeline_started.set()
            frames = [audio(20) for _ in range(13)] + [TextFrame(text="kept")]
            return gate, await run_test(RitaListenGate(gate), frames_to_send=frames)

        gate, (down, _) = asyncio.run(scenario())
        # Nothing heard before «بسمعك» reaches the recogniser; other frames pass.
        self.assertEqual([type(frame).__name__ for frame in down], ["TextFrame"])
        self.assertTrue(gate.learner_audio.is_set())

    def test_after_bot_ready_every_frame_passes(self):
        async def scenario():
            gate = ReadyGate()
            gate.open = True
            return await run_test(RitaListenGate(gate), frames_to_send=[audio(20), audio(20)])

        down, _ = asyncio.run(scenario())
        self.assertEqual(len(down), 2)

    def test_the_gate_sits_right_after_the_transport_and_greets_once(self):
        source = (ROOT / "bot.py").read_text(encoding="utf-8")
        self.assertIn("transport.input(),\n            RitaListenGate(ready_gate),\n            stt,", source)
        self.assertIn("install_ready_gate(task.rtvi, ready_gate, ready_released, greet_learner)", source)
        # The audio itself is what the gate waits for, not the subscription to it.
        self.assertNotIn("ready_gate.learner_audio.set()", source)


if __name__ == "__main__":
    unittest.main()
