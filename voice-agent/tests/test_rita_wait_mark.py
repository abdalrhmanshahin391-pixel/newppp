"""[[WAIT]]: a free-talk line that reads cut off gets no answer; Uzyra keeps listening."""

import asyncio
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pipecat.frames.frames import LLMContextFrame, LLMTextFrame
from pipecat.processors.aggregators.llm_context import LLMContext
from pipecat.services.groq.llm import GroqLLMService
from pipecat.tests.utils import run_test

from rita_groq_llm import RitaGroqLLMService
from rita_latency import RitaLatencyRecorder
from rita_wait_mark import WaitMark


def feed(pieces):
    mark = WaitMark()
    passed = "".join(mark.feed(piece) for piece in pieces)
    tail, waited = mark.finish()
    return passed + tail, waited


class WaitMarkTests(unittest.TestCase):
    def test_wait_is_swallowed_even_when_it_arrives_in_pieces(self):
        for pieces in (["[[WAIT]]"], ["[[WA", "IT]]"], [" [", "[ wait ]", "]"], ["[[WAIT]]", " Go on."]):
            self.assertEqual(feed(pieces), ("", True), pieces)

    def test_a_grammar_mark_before_the_wait_is_still_a_wait(self):
        # The prompt says a [[WAIT]] has no mark; a model that adds one must not get it spoken.
        for pieces in (["[[FIX]] [[WAIT]]"], ["[[OK]]", "[[WA", "IT]]"]):
            self.assertEqual(feed(pieces), ("", True), pieces)

    def test_a_lone_grammar_mark_still_reaches_the_page(self):
        self.assertEqual(feed(["[[OK]]"]), ("[[OK]]", False))

    def test_any_other_answer_passes_whole_and_at_once(self):
        self.assertEqual(feed(["Free", " to…?"]), ("Free to…?", False))
        self.assertEqual(feed(["[[O", "K]] Nice!"]), ("[[OK]] Nice!", False))
        self.assertEqual(feed(["[[FIX]] What do you do there?"]), ("[[FIX]] What do you do there?", False))
        # A reply that only mentions waiting is a reply.
        self.assertEqual(feed(["Wait, ", "what?"]), ("Wait, what?", False))

    def test_the_first_letter_that_cannot_be_a_wait_releases_the_text(self):
        mark = WaitMark()
        self.assertEqual(mark.feed("[["), "")
        self.assertEqual(mark.feed("OK]] "), "")  # could still be "[[OK]] [[WAIT]]"
        self.assertEqual(mark.feed("N"), "[[OK]] N")
        self.assertEqual(mark.feed("ice!"), "ice!")


class FakeStream(RitaGroqLLMService):
    """The real service with the network call replaced by fixed stream pieces."""

    pieces: tuple[str, ...] = ()

    async def _process_context(self, context):
        for piece in self.pieces:
            await self._push_llm_text(piece)


def service(pieces, on_wait):
    llm = FakeStream(
        api_key="test",
        latency_recorder=RitaLatencyRecorder(session_id="t"),
        on_wait=on_wait,
        settings=GroqLLMService.Settings(model="openai/gpt-oss-120b"),
    )
    llm.pieces = tuple(pieces)
    return llm


async def answer(pieces, *, free_talk=True):
    waits = []

    async def on_wait():
        waits.append(True)

    llm = service(pieces, on_wait if free_talk else None)
    context = LLMContext([{"role": "user", "content": "People are free to."}])
    down, _ = await run_test(llm, frames_to_send=[LLMContextFrame(context=context)])
    text = "".join(frame.text for frame in down if isinstance(frame, LLMTextFrame))
    return text, len(waits)


class ServiceTests(unittest.TestCase):
    def test_a_wait_answer_never_leaves_the_model_and_is_reported_once(self):
        self.assertEqual(asyncio.run(answer(["[[WA", "IT]]"])), ("", 1))

    def test_an_ordinary_answer_streams_on_unchanged(self):
        self.assertEqual(asyncio.run(answer(["[[OK]] ", "Nice!"])), ("[[OK]] Nice!", 0))

    def test_outside_free_talk_nothing_is_held(self):
        # Lessons never ask for [[WAIT]], so their stream is left exactly as it was.
        self.assertEqual(asyncio.run(answer(["Hello", "!"], free_talk=False)), ("Hello!", 0))


if __name__ == "__main__":
    unittest.main()
