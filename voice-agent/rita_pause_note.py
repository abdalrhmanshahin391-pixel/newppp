"""A hidden note on a free-talk line the learner may have left unfinished.

The turn policy ends a turn when the words look finished, even if Smart Turn (which listens to
the voice) has not agreed yet: a line that ends on a full stop after a short wait, a line with no
mark that reads as finished, and the 1.5 s timeout after Smart Turn heard an unfinished voice. On
those paths the learner may have stopped to think («إيه، كيف ممكن أحكي.»). The free-talk model
then gets the line with a short note at the end, so it can ask «شكلك ما كملت كلامك» instead of
guessing. The prompt says the note is not the learner's words. The wait itself does not change.
"""

from __future__ import annotations

#: Added after the learner's words in the model's copy of the chat; never shown or spoken.
PAUSE_NOTE = "[paused here: this may be unfinished]"

#: Stop paths on which Smart Turn had not said the learner was done.
MAYBE_UNFINISHED_PATHS = frozenset({"period", "unpunctuated", "timeout"})


def maybe_unfinished(stop_path: str | None) -> bool:
    """True when the turn ended on a path where the voice still sounded unfinished."""

    return stop_path in MAYBE_UNFINISHED_PATHS


def with_pause_note(content: str) -> str:
    """The learner's line with the note at the end, added once."""

    text = content.rstrip()
    if not text or text.endswith(PAUSE_NOTE):
        return content
    return f"{text} {PAUSE_NOTE}"


def same_line(a: str | None, b: str | None) -> bool:
    """The committed line and the line in the model's chat are the same words."""

    return a is not None and b is not None and " ".join(a.split()) == " ".join(b.split())
