"""Hidden notes on a free-talk line the learner may have left unfinished.

The turn policy ends a turn when the words look finished, even if Smart Turn (which listens to
the voice) has not agreed yet: a line that ends on a full stop after a short wait, a line with no
mark that reads as finished, the 1.5 s net after Smart Turn heard an unfinished voice, and the
controller's outer timer. On those paths the learner may have stopped to think («إيه، كيف ممكن
أحكي.»). The free-talk model then gets the line with a short note at the end. If the line reads
cut off it answers only [[WAIT]] (rita_wait_mark.py): Uzyra says nothing and keeps listening, and
the learner's next words join the same line. The prompt says the note is not the learner's words.

A line that stopped mid-sentence and stayed quiet through the whole patience wait (3.5 s, the
"patience" path), or a [[WAIT]] line followed by more quiet (bot.py), gets the long-pause note
instead: then Uzyra helps them go on in a few words, never "you didn't finish".
"""

from __future__ import annotations

#: Added after the learner's words in the model's copy of the chat; never shown or spoken.
PAUSE_NOTE = "[paused here: this may be unfinished]"

#: The learner stopped mid-sentence a while ago and is still quiet: help them go on.
LONG_PAUSE_NOTE = "[long pause: they stopped mid-sentence and are still quiet]"

#: Stop paths on which Smart Turn had not said the learner was done.
MAYBE_UNFINISHED_PATHS = frozenset({"period", "unpunctuated", "timeout", "net"})

#: The stop path of a turn that stopped mid-sentence and waited the whole patience wait.
LONG_PAUSE_PATHS = frozenset({"patience"})


def maybe_unfinished(stop_path: str | None) -> bool:
    """True when the turn ended on a path where the voice or the words still sounded unfinished."""

    return stop_path in MAYBE_UNFINISHED_PATHS or stop_path in LONG_PAUSE_PATHS


def strip_notes(content: str) -> str:
    """The learner's own words, without any note of ours."""

    text = content
    for note in (PAUSE_NOTE, LONG_PAUSE_NOTE):
        text = text.replace(note, "")
    return " ".join(text.split())


def with_pause_note(content: str) -> str:
    """The learner's line with the note at the end, added once."""

    text = content.rstrip()
    if not text or text.endswith(PAUSE_NOTE):
        return content
    return f"{text} {PAUSE_NOTE}"


def with_long_pause_note(content: str) -> str:
    """The learner's line with the long-pause note instead of any other note, added once."""

    text = strip_notes(content)
    if not text:
        return content
    return f"{text} {LONG_PAUSE_NOTE}"


def note_for(stop_path: str | None, content: str) -> str:
    """The line as the model should read it after a turn that ended on `stop_path`."""

    if stop_path in LONG_PAUSE_PATHS:
        return with_long_pause_note(content)
    if stop_path in MAYBE_UNFINISHED_PATHS:
        return with_pause_note(content)
    return content


def same_line(a: str | None, b: str | None) -> bool:
    """The committed line and the line in the model's chat are the same words."""

    return a is not None and b is not None and " ".join(a.split()) == " ".join(b.split())


def joined_line(earlier: str, later: str) -> str:
    """Two pieces of one learner sentence (they went on before Uzyra's answer was heard)."""

    return " ".join(part for part in (strip_notes(earlier), later.strip()) if part)
