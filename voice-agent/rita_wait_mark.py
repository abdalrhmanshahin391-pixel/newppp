"""[[WAIT]]: the free-conversation model's way to say "they have not finished" without a word.

When the learner's line reads cut off ("In my opinion." with the pause note, "The aspect that."),
the model answers only [[WAIT]] (rita_free_talk_prompt.py). The language-model service holds the
start of every answer until it is clearly [[WAIT]] or clearly not, and swallows a [[WAIT]] answer
whole, so nothing is spoken, nothing reaches the page or the chat history, and Uzywa keeps
listening (bot.py). The learner's next words then join the same line (rita_turn_router.py), or,
after more quiet, Uzywa helps them go on in a few words (the long-pause note, rita_pause_note.py).

The mark can arrive split across stream pieces ("[[WA" + "IT]]"), and the model may put its grammar
mark first ("[[FIX]] [[WAIT]]") although the prompt says a [[WAIT]] has none: both are a wait. Any
other start, including [[OK]] or [[FIX]] followed by a reply, is let through as soon as it is clear.
"""

from __future__ import annotations

import re

WAIT_MARK = "[[wait]]"
#: The starts that are a wait, without spaces: the mark alone or after a grammar mark.
_WAIT_STARTS = (WAIT_MARK, "[[ok]]" + WAIT_MARK, "[[fix]]" + WAIT_MARK)
_GRAMMAR_MARK_ONLY = re.compile(r"^\s*\[\[\s*(?:ok|fix)\s*\]\]\s*$", re.IGNORECASE)
_LEADING_WAIT = re.compile(
    r"^\s*(?:\[\[\s*(?:ok|fix)\s*\]\]\s*)?\[\[\s*wait\s*\]\]", re.IGNORECASE
)


class WaitMark:
    """The pure part: feed the stream pieces of one answer, get back what may go on."""

    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        self.held = ""
        self.decided = False
        #: the answer is [[WAIT]]: everything in it is swallowed
        self.waiting = False

    def feed(self, piece: str) -> str:
        """The text to pass on now ('' while it may still become the mark, or after it)."""
        if self.waiting:
            return ""
        if self.decided:
            return piece
        text = self.held + piece
        if _LEADING_WAIT.match(text):
            self.waiting = True
            self.decided = True
            self.held = ""
            return ""
        compact = re.sub(r"\s+", "", text).lower()
        if any(start.startswith(compact) for start in _WAIT_STARTS):
            self.held = text
            return ""
        self.decided = True
        self.held = ""
        return text

    def finish(self) -> tuple[str, bool]:
        """At the end of the answer: (text to pass on after all, the answer was [[WAIT]]).

        Text still held here is spaces, a piece of the mark ("[[WA") or a grammar mark with nothing
        after it ("[[OK]]"): only the last one is passed on, so the page still gets its mark.
        """
        tail = "" if self.decided else self.held
        waited = self.waiting
        self.reset()
        return (tail if _GRAMMAR_MARK_ONLY.match(tail) else "", waited)
