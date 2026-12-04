"""Listen while thinking: Uzyra's first sound waits a moment if the learner starts again."""

import asyncio
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pipecat.frames.frames import (
    InterruptionFrame,
    TTSAudioRawFrame,
    TTSStartedFrame,
    UserStartedSpeakingFrame,
    UserStoppedSpeakingFrame,
    VADUserStartedSpeakingFrame,
)
from pipecat.pipeline.pipeline import Pipeline
from pipecat.tests.utils import SleepFrame, run_test

from rita_thinking_hold import DEFAULT_HOLD_SECS, RitaThinkingHold, thinking_hold_secs

HOLD = 0.3


def audio() -> TTSAudioRawFrame:
    return TTSAudioRawFrame(audio=b"\x00\x00" * 240, sample_rate=24_000, num_channels=1)


class Reports:
    def __init__(self):
        self.resumed = 0
        self.heard = 0

    async def on_resumed(self):
        self.resumed += 1

    async def on_heard(self):
        self.heard += 1


async def run(frames, hold=HOLD):
    reports = Reports()
    processor = RitaThinkingHold(
        hold_secs=hold, on_resumed=reports.on_resumed, on_heard=reports.on_heard
    )
    down, _ = await run_test(Pipeline([processor]), frames_to_send=frames)
    return down, reports


def audio_count(frames) -> int:
    return sum(1 for frame in frames if isinstance(frame, TTSAudioRawFrame))


class ThinkingHoldTests(unittest.TestCase):
    def test_a_reply_after_the_learner_finished_plays_at_once(self):
        down, reports = asyncio.run(
            run([UserStoppedSpeakingFrame(), TTSStartedFrame(), audio(), audio()])
        )
        self.assertEqual(audio_count(down), 2)
        self.assertEqual((reports.heard, reports.resumed), (1, 0))

    def test_a_learner_who_goes_on_drops_the_unheard_reply(self):
        frames = [
            UserStoppedSpeakingFrame(),
            VADUserStartedSpeakingFrame(),  # a breath, then their voice again
            TTSStartedFrame(),
            audio(),
            audio(),
            SleepFrame(sleep=0.05),
            UserStartedSpeakingFrame(),  # their words became a new turn
            InterruptionFrame(),
            SleepFrame(sleep=HOLD + 0.1),
        ]
        down, reports = asyncio.run(run(frames))
        self.assertEqual(audio_count(down), 0, "her held audio played over the learner")
        self.assertEqual((reports.resumed, reports.heard), (1, 0))

    def test_a_noise_only_delays_the_reply_and_keeps_its_order(self):
        frames = [
            UserStoppedSpeakingFrame(),
            VADUserStartedSpeakingFrame(),  # a cough: no words follow
            TTSStartedFrame(),
            audio(),
            audio(),
            SleepFrame(sleep=HOLD + 0.15),
            audio(),
        ]
        down, reports = asyncio.run(run(frames))
        kinds = [type(frame).__name__ for frame in down if isinstance(frame, (TTSStartedFrame, TTSAudioRawFrame))]
        self.assertEqual(kinds, ["TTSStartedFrame", "TTSAudioRawFrame", "TTSAudioRawFrame", "TTSAudioRawFrame"])
        self.assertEqual((reports.heard, reports.resumed), (1, 0))

    def test_once_she_is_heard_a_voice_holds_nothing(self):
        frames = [
            UserStoppedSpeakingFrame(),
            audio(),
            VADUserStartedSpeakingFrame(),  # the interruption gate decides from here on
            audio(),
        ]
        down, reports = asyncio.run(run(frames))
        self.assertEqual(audio_count(down), 2)
        self.assertEqual(reports.resumed, 0)

    def test_a_turn_with_no_answer_at_all_still_reports_the_learner_going_on(self):
        # [[WAIT]]: the model said nothing; the learner's next words continue the same line.
        frames = [UserStoppedSpeakingFrame(), SleepFrame(sleep=0.05), UserStartedSpeakingFrame()]
        _, reports = asyncio.run(run(frames))
        self.assertEqual(reports.resumed, 1)

    def test_switched_off_nothing_is_held(self):
        frames = [UserStoppedSpeakingFrame(), VADUserStartedSpeakingFrame(), audio()]
        down, _ = asyncio.run(run(frames, hold=0))
        self.assertEqual(audio_count(down), 1)


class SettingTests(unittest.TestCase):
    def test_the_hold_follows_patience_and_is_bounded(self):
        self.assertEqual(thinking_hold_secs({}, 3.5), DEFAULT_HOLD_SECS)
        self.assertEqual(thinking_hold_secs({}, 0.0), 0.0)
        self.assertEqual(thinking_hold_secs({"thinkingHoldSecs": 5}, 3.5), 1.0)
        self.assertEqual(thinking_hold_secs({"thinkingHoldSecs": "x"}, 3.5), DEFAULT_HOLD_SECS)


if __name__ == "__main__":
    unittest.main()
