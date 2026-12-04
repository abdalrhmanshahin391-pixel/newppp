"""Patience: a learner who stops mid-sentence is not answered; a finished turn is (rita_turn_policy.py).

The strategy runs with a fake Smart Turn (it says "done" or not, with a probability) and the real
Pipecat task manager. Waits are shortened so the tests stay fast; the decisions are the real ones.
"""

import asyncio
import sys
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pipecat.audio.turn.base_turn_analyzer import BaseTurnAnalyzer, BaseTurnParams, EndOfTurnState
from pipecat.frames.frames import (
    InterimTranscriptionFrame,
    TranscriptionFrame,
    VADUserStartedSpeakingFrame,
    VADUserStoppedSpeakingFrame,
)
from pipecat.metrics.metrics import TurnMetricsData
from pipecat.utils.asyncio.task_manager import TaskManager, TaskManagerParams

import rita_turn_policy
from rita_turn_policy import (
    DEFAULT_PATIENCE_SECS,
    LEGACY_TIMEOUT_SECS,
    MAX_PATIENCE_SECS,
    OUTER_TIMEOUT_SECS,
    RitaBoundedTurnStopStrategy,
    TurnRhythm,
    controller_timeout_secs,
    net_wait_secs,
    patience_secs,
    patience_wait_secs,
    with_rhythm,
)

PATIENCE = 0.5
NET = 0.25


class FakeSmartTurn(BaseTurnAnalyzer):
    """Answers like Smart Turn v3 at each pause: done or not, and how sure."""

    def __init__(self):
        super().__init__(sample_rate=16_000)
        self.done = False
        self.probability = 0.2

    @property
    def speech_triggered(self) -> bool:
        return True

    @property
    def params(self) -> BaseTurnParams:
        return BaseTurnParams()

    def append_audio(self, buffer: bytes, is_speech: bool) -> EndOfTurnState:
        return EndOfTurnState.INCOMPLETE

    async def analyze_end_of_turn(self):
        state = EndOfTurnState.COMPLETE if self.done else EndOfTurnState.INCOMPLETE
        return state, TurnMetricsData(
            processor="fake",
            is_complete=self.done,
            probability=self.probability,
            e2e_processing_time_ms=1.0,
        )

    def clear(self):
        pass


_CALLS: list["Call"] = []


class Call:
    """One learner, one strategy; `commits` are the turns it ended, with when and why."""

    def __init__(self, patience: float = PATIENCE, rhythm: TurnRhythm | None = None):
        _CALLS.append(self)
        self.smart_turn = FakeSmartTurn()
        self.strategy = RitaBoundedTurnStopStrategy(
            turn_analyzer=self.smart_turn,
            bounded_secs=0.05,
            unpunctuated_secs=0.6,
            period_secs=0.15,
            patience_secs=patience,
            rhythm=rhythm,
        )
        self.commits: list[tuple[str | None, str | None, float]] = []
        self.started = time.monotonic()

    async def setup(self):
        manager = TaskManager()
        manager.setup(TaskManagerParams(loop=asyncio.get_running_loop()))
        await self.strategy.setup(manager)

        async def stopped(strategy, params):
            self.commits.append(
                (strategy.last_stop_path, strategy.last_ending, time.monotonic() - self.started)
            )
            await strategy.reset()  # what the controller does after a turn ends

        self.strategy.add_event_handler("on_user_turn_stopped", stopped)
        return self

    async def say(self, text: str, *, done: bool, probability: float):
        """The learner says one piece and pauses; Smart Turn judges the pause."""
        self.smart_turn.done = done
        self.smart_turn.probability = probability
        await self.strategy.process_frame(VADUserStartedSpeakingFrame())
        await self.strategy.process_frame(VADUserStoppedSpeakingFrame(stop_secs=0.2))
        await self.strategy.process_frame(
            TranscriptionFrame(text=text, user_id="u", timestamp="t", finalized=True)
        )

    async def say_words_first(self, text: str, *, done: bool, probability: float, tail: str = ""):
        """The recogniser closes the words before the voice stops; `tail`: words heard after them."""
        self.smart_turn.done = done
        self.smart_turn.probability = probability
        await self.strategy.process_frame(VADUserStartedSpeakingFrame())
        await self.strategy.process_frame(
            TranscriptionFrame(text=text, user_id="u", timestamp="t", finalized=True)
        )
        if tail:
            await self.strategy.process_frame(
                InterimTranscriptionFrame(text=tail, user_id="u", timestamp="t")
            )
        await self.strategy.process_frame(VADUserStoppedSpeakingFrame(stop_secs=0.2))

    async def speaks_again(self):
        await self.strategy.process_frame(VADUserStartedSpeakingFrame())

    async def hang_up(self):
        await self.strategy.cleanup()  # no commit task outlives the call


def run(coro):
    async def main():
        try:
            await coro
        finally:
            while _CALLS:
                await _CALLS.pop().hang_up()

    asyncio.run(main())


class PatienceTests(unittest.TestCase):
    def setUp(self):
        self._net = rita_turn_policy.NET_SECS
        rita_turn_policy.NET_SECS = NET

    def tearDown(self):
        rita_turn_policy.NET_SECS = self._net

    def test_a_breath_mid_sentence_is_not_answered_before_the_patience_wait(self):
        async def scenario():
            call = await Call().setup()
            await call.say("People are free to.", done=False, probability=0.3)
            await asyncio.sleep(PATIENCE * 0.6)
            self.assertEqual(call.commits, [], "answered while the learner was taking a breath")
            await asyncio.sleep(PATIENCE * 0.7)
            self.assertEqual(len(call.commits), 1)
            path, ending, at = call.commits[0]
            self.assertEqual((path, ending), ("patience", "hanging"))
            self.assertGreaterEqual(at, PATIENCE)

        run(scenario())

    def test_a_voice_that_sounds_done_does_not_end_a_sentence_on_the(self):
        async def scenario():
            call = await Call().setup()
            await call.say("I went there with my.", done=True, probability=0.97)
            await asyncio.sleep(0.1)
            self.assertEqual(call.commits, [], "Smart Turn's done was not held for the hanging word")
            await asyncio.sleep(PATIENCE)
            self.assertEqual([c[0] for c in call.commits], ["patience"])

        run(scenario())

    def test_going_on_after_the_breath_makes_one_turn(self):
        async def scenario():
            call = await Call().setup()
            await call.say("People are free to.", done=False, probability=0.3)
            await asyncio.sleep(PATIENCE * 0.5)
            await call.say("vote for anyone they want.", done=True, probability=0.95)
            await asyncio.sleep(0.05)
            self.assertEqual(len(call.commits), 1)
            self.assertEqual(call.commits[0][:2], ("smart", "open"))
            self.assertEqual(call.strategy.last_resume_count, 1)

        run(scenario())

    def test_a_finished_question_is_answered_at_once_as_before(self):
        async def scenario():
            call = await Call().setup()
            await call.say("How are you?", done=True, probability=0.95)
            await asyncio.sleep(0.02)
            self.assertEqual([c[0] for c in call.commits], ["smart"])

        run(scenario())

    def test_an_unfinished_voice_with_ordinary_words_keeps_the_old_net(self):
        async def scenario():
            call = await Call().setup()
            # No closing mark, too short to read as finished, nothing hanging: the voice decides.
            await call.say("Ice cream", done=False, probability=0.8)
            await asyncio.sleep(NET * 0.6)
            self.assertEqual(call.commits, [])
            await asyncio.sleep(NET * 0.8)
            self.assertEqual([c[0] for c in call.commits], ["net"])

        run(scenario())

    def test_a_thinking_sound_waits_like_a_hanging_word(self):
        async def scenario():
            call = await Call().setup()
            await call.say("So, um.", done=True, probability=0.9)
            await asyncio.sleep(PATIENCE * 0.6)
            self.assertEqual(call.commits, [])
            await asyncio.sleep(PATIENCE * 0.7)
            self.assertEqual(call.commits[0][:2], ("patience", "thinking"))

        run(scenario())

    def test_switched_off_the_strategy_behaves_as_before(self):
        async def scenario():
            call = await Call(patience=0).setup()
            # A hanging line is left to the controller's 1.5 s timer: no commit from the strategy.
            await call.say("People are free to.", done=False, probability=0.3)
            await asyncio.sleep(0.4)
            self.assertEqual(call.commits, [])
            # And Smart Turn's "done" is taken at once, whatever the words.
            await call.say("I went there with my.", done=True, probability=0.97)
            await asyncio.sleep(0.02)
            self.assertEqual([c[0] for c in call.commits], ["smart"])
            self.assertIsNone(call.strategy.last_ending)

        run(scenario())

    def test_a_learner_who_resumed_late_gets_a_little_longer_next_time(self):
        async def scenario():
            call = await Call().setup()
            await call.say("Ice cream", done=False, probability=0.4)
            await asyncio.sleep(rita_turn_policy.NET_SECS * 0.8)  # resumed late in the net wait
            await call.speaks_again()
            self.assertGreater(call.strategy.rhythm.extra, 0)

        rhythm_net = rita_turn_policy.NET_SECS
        rita_turn_policy.NET_SECS = 1.0  # a wait long enough to learn from
        try:
            run(scenario())
        finally:
            rita_turn_policy.NET_SECS = rhythm_net


class RhythmTests(unittest.TestCase):
    def test_cut_ins_lengthen_the_waits_within_bounds(self):
        rhythm = TurnRhythm()
        base = patience_wait_secs(DEFAULT_PATIENCE_SECS, rhythm)
        rhythm.cut_in()
        self.assertGreater(patience_wait_secs(DEFAULT_PATIENCE_SECS, rhythm), base)
        for _ in range(20):
            rhythm.cut_in()
        self.assertEqual(rhythm.extra, TurnRhythm.MAX_EXTRA)
        self.assertEqual(patience_wait_secs(DEFAULT_PATIENCE_SECS, rhythm), MAX_PATIENCE_SECS)
        self.assertLessEqual(net_wait_secs(rhythm), rita_turn_policy.MAX_NET_SECS)

    def test_clean_turns_bring_the_speed_back(self):
        rhythm = TurnRhythm()
        rhythm.cut_in()
        before = rhythm.extra
        for _ in range(TurnRhythm.CLEAN_TURNS_TO_DECAY):
            rhythm.clean_turn()
        self.assertLess(rhythm.extra, before)
        for _ in range(100):
            rhythm.clean_turn()
        self.assertEqual(rhythm.extra, 0.0)

    def test_short_waits_and_early_resumes_teach_nothing(self):
        rhythm = TurnRhythm()
        rhythm.resumed_after(0.25, 0.3)  # a question's quick wait
        rhythm.resumed_after(0.2, 1.5)  # resumed early in a long wait
        self.assertEqual(rhythm.extra, 0.0)
        rhythm.resumed_after(1.2, 1.5)
        self.assertGreater(rhythm.extra, 0.0)

    def test_a_plain_full_stop_grows_with_the_rhythm_but_stays_bounded(self):
        rhythm = TurnRhythm()
        self.assertEqual(with_rhythm(0.9, rhythm), 0.9)
        rhythm.extra = 1.5
        self.assertEqual(with_rhythm(0.9, rhythm), rita_turn_policy.MAX_RHYTHM_COMMIT_SECS)


class WordsAndRepeatsTests(unittest.TestCase):
    """The iPad call of 4 Dec 2026."""

    def setUp(self):
        self._net = rita_turn_policy.NET_SECS
        rita_turn_policy.NET_SECS = NET

    def tearDown(self):
        rita_turn_policy.NET_SECS = self._net

    def test_a_stretched_thinking_sound_waits_even_when_the_voice_sounds_done(self):
        async def scenario():
            call = await Call().setup()
            await call.say(".آآ", done=True, probability=0.9)
            await asyncio.sleep(NET * 1.5)
            self.assertEqual(call.commits, [], "answered «آآ» while the learner was thinking")
            await asyncio.sleep(PATIENCE)
            self.assertEqual(call.commits[0][:2], ("patience", "thinking"))

        run(scenario())

    def test_a_greeting_whose_words_came_before_the_voice_stopped_is_quick(self):
        async def scenario():
            call = await Call().setup()
            await call.say_words_first("مرحبا، كيف حالك؟", done=False, probability=0.3)
            await asyncio.sleep(0.12)
            self.assertEqual([c[0] for c in call.commits], ["quick"])

        run(scenario())

    def test_an_unpunctuated_greeting_is_a_short_phrase_not_a_maybe_unfinished_line(self):
        async def scenario():
            call = await Call().setup()
            await call.say("مرحبا كيف حالك", done=False, probability=0.3)
            await asyncio.sleep(0.12)
            self.assertEqual([c[0] for c in call.commits], ["short_phrase"])

        run(scenario())

    def test_words_still_coming_after_the_closed_ones_keep_the_net(self):
        async def scenario():
            call = await Call().setup()
            await call.say_words_first("How are you?", done=False, probability=0.3, tail="and")
            await asyncio.sleep(0.12)
            self.assertEqual(call.commits, [], "committed before the rest of the words arrived")
            await asyncio.sleep(NET)
            self.assertEqual([c[0] for c in call.commits], ["net"])

        run(scenario())

    def test_saying_the_same_line_again_makes_her_quicker_not_slower(self):
        rhythm = TurnRhythm()
        rhythm.cut_in()
        rhythm.cut_in()
        before = rhythm.extra
        rhythm.too_slow()
        self.assertLess(rhythm.extra, before)
        for _ in range(10):
            rhythm.too_slow()
        self.assertEqual(rhythm.extra, 0.0)


class SettingTests(unittest.TestCase):
    def test_patience_is_on_by_default_and_has_a_kill_switch(self):
        self.assertEqual(patience_secs({}), DEFAULT_PATIENCE_SECS)
        self.assertEqual(patience_secs({"turnPatience": False}), 0.0)
        self.assertEqual(patience_secs({"turnPatience": "off"}), 0.0)

    def test_the_patience_wait_is_clamped_and_forgiving(self):
        self.assertEqual(patience_secs({"patienceSecs": 0.5}), 2.0)
        self.assertEqual(patience_secs({"patienceSecs": 30}), MAX_PATIENCE_SECS)
        self.assertEqual(patience_secs({"patienceSecs": "x"}), DEFAULT_PATIENCE_SECS)

    def test_the_controller_timer_is_only_an_outer_net_with_patience(self):
        self.assertEqual(controller_timeout_secs(DEFAULT_PATIENCE_SECS), OUTER_TIMEOUT_SECS)
        self.assertGreater(OUTER_TIMEOUT_SECS, MAX_PATIENCE_SECS)
        self.assertEqual(controller_timeout_secs(0.0), LEGACY_TIMEOUT_SECS)


if __name__ == "__main__":
    unittest.main()
