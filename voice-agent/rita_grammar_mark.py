"""The grammar mark at the start of a free-conversation reply, kept out of Uzyra's voice (Dec 2026).

Uzyra starts her reply with [[OK]] when the learner's sentence in the language they learn is right
and [[FIX]] when it has a real mistake (rita_free_talk_prompt.py). The website reads the mark from
the model's text (the bot-llm-text messages carry it before this processor changes anything) and
shows a small check or "!" under the learner's sentence. Here it is removed from the stream before
the voice, so it is never spoken and never kept in what she said.

The mark can arrive split across stream pieces ("[[O" + "K]]"), so the start of each answer is held
until it is clearly a mark or clearly not one.
"""

from __future__ import annotations

import re

from pipecat.frames.frames import (
    Frame,
    InterruptionFrame,
    LLMFullResponseEndFrame,
    LLMFullResponseStartFrame,
    LLMTextFrame,
)
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor

from pipecat.processors.frameworks.rtvi import RTVIServerMessageFrame

MARKS = ("[[ok]]", "[[fix]]")
_LEADING_MARK = re.compile(r"^\s*\[\[\s*(ok|fix)\s*\]\]\s*", re.IGNORECASE)


def _could_be_mark(text: str) -> bool:
    """True while the start of the answer may still become a mark."""
    compact = re.sub(r"\s+", "", text).lower()
    return any(mark.startswith(compact) for mark in MARKS)


class MarkStrip:
    """The pure part: feed the stream pieces of one answer, get back what may be spoken."""

    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        self.held = ""
        self.decided = False
        self.mark: str | None = None

    def feed(self, piece: str) -> str:
        if self.decided:
            return piece
        text = self.held + piece
        found = _LEADING_MARK.match(text)
        if found:
            self.decided = True
            self.held = ""
            self.mark = found.group(1).lower()
            return text[found.end():]
        if _could_be_mark(text):
            self.held = text
            return ""
        self.decided = True
        self.held = ""
        return text

    def finish(self) -> str:
        """At the end of the answer: held text that was not a mark after all."""
        tail = "" if self.decided else self.held
        self.reset()
        return tail if not _could_be_mark(tail) or not tail.strip() else ""


class RitaGrammarMarkStrip(FrameProcessor):
    """Place right after the language model, before the sheet splitter."""

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self._strip = MarkStrip()

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if direction != FrameDirection.DOWNSTREAM:
            await self.push_frame(frame, direction)
            return
        if isinstance(frame, (LLMFullResponseStartFrame, InterruptionFrame)):
            self._strip.reset()
        elif isinstance(frame, LLMTextFrame):
            previous = self._strip.mark
            speak = self._strip.feed(frame.text)
            if self._strip.mark and previous is None:
                await self.push_frame(RTVIServerMessageFrame(
                    data={"type": "rita-grammar-mark", "mark": self._strip.mark}
                ), direction)
            if not speak:
                return
            frame.text = speak
        elif isinstance(frame, LLMFullResponseEndFrame):
            tail = self._strip.finish()
            if tail:
                await self.push_frame(LLMTextFrame(tail), direction)
        await self.push_frame(frame, direction)
