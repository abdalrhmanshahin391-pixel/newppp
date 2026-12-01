"""The [[OK]] / [[FIX]] mark is never spoken (rita_grammar_mark.py)."""

from rita_grammar_mark import MarkStrip


def speak(pieces):
    strip = MarkStrip()
    out = "".join(strip.feed(p) for p in pieces) + strip.finish()
    return out, strip


def test_the_mark_is_taken_off_and_kept_aside():
    out, _ = speak(["[[OK]] Nice! ", "What do you do there?"])
    assert out == "Nice! What do you do there?"
    strip = MarkStrip()
    assert strip.feed("[[FIX]]\nالصح") == "الصح"
    assert strip.mark == "fix"


def test_a_mark_split_across_pieces():
    strip = MarkStrip()
    assert strip.feed("[[") == ""
    assert strip.feed("Fi") == ""
    assert strip.feed("x]] الصح: ") == "الصح: "
    assert strip.mark == "fix"
    assert strip.feed("\"I have worked\"") == "\"I have worked\""


def test_an_answer_without_a_mark_is_spoken_whole():
    assert speak(["آسفة إنك ", "حاسس هيك."])[0] == "آسفة إنك حاسس هيك."
    # Starts like a mark but is not one: released as soon as that is clear.
    strip = MarkStrip()
    assert strip.feed("[[SHE") == "[[SHE"
    assert speak(["[", "x] hi"])[0] == "[x] hi"


def test_a_mark_with_nothing_after_it_says_nothing():
    assert speak(["[[OK", "]]"])[0] == ""
    assert speak(["[[O"])[0] == ""  # cut off mid-mark: never spoken


def test_each_answer_starts_afresh():
    strip = MarkStrip()
    strip.feed("[[OK]] Fine.")
    strip.finish()
    assert strip.feed("[[FIX]] Wrong.") == "Wrong."
    assert strip.mark == "fix"
