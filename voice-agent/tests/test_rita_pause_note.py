"""A free-talk line the voice or the words left unfinished reaches the model with a short note
(rita_pause_note.py): a cut-off line is answered with [[WAIT]], a long quiet with help."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from rita_free_talk_prompt import free_talk_prompt
from rita_pause_note import (
    LONG_PAUSE_NOTE,
    PAUSE_NOTE,
    joined_line,
    maybe_unfinished,
    note_for,
    same_line,
    strip_notes,
    with_long_pause_note,
    with_pause_note,
)

ROOT = Path(__file__).resolve().parents[1]


def test_only_the_paths_where_smart_turn_had_not_agreed_get_a_note():
    for path in ("period", "unpunctuated", "timeout", "net", "patience"):
        assert maybe_unfinished(path)
    for path in ("smart", "quick", "short_phrase", None):
        assert not maybe_unfinished(path)


def test_the_note_is_added_once_after_the_words():
    line = "إيه، كيف ممكن أحكي."
    noted = with_pause_note(line)
    assert noted == f"{line} {PAUSE_NOTE}"
    assert with_pause_note(noted) == noted
    assert with_pause_note("  ") == "  "


def test_a_long_quiet_replaces_the_short_note_once():
    line = "People are free to."
    assert with_long_pause_note(with_pause_note(line)) == f"{line} {LONG_PAUSE_NOTE}"
    assert with_long_pause_note(with_long_pause_note(line)) == f"{line} {LONG_PAUSE_NOTE}"
    assert note_for("patience", line) == f"{line} {LONG_PAUSE_NOTE}"
    assert note_for("net", line) == f"{line} {PAUSE_NOTE}"
    assert note_for("smart", line) == line


def test_two_pieces_of_one_sentence_join_without_our_notes():
    assert joined_line(f"People are free to. {PAUSE_NOTE}", " vote. ") == "People are free to. vote."
    assert strip_notes(f"a {PAUSE_NOTE} b {LONG_PAUSE_NOTE}") == "a b"


def test_the_note_goes_only_on_the_same_line():
    assert same_line("I want  to", "I want to ")
    assert not same_line("I want to", "I want to go")
    assert not same_line(None, "I want to")


def test_the_free_talk_prompt_explains_both_notes_and_marks_every_line():
    prompt = free_talk_prompt({"name": "German"})
    assert PAUSE_NOTE in prompt and LONG_PAUSE_NOTE in prompt
    assert "answer only [[WAIT]]" in prompt
    assert "Mark every such line, short ones too" in prompt
    assert "never tell them they did not finish" in " ".join(prompt.split())


def test_a_cut_off_line_is_waited_for_not_asked_about():
    # Dec 2026: "Looks like you didn't finish" was said over learners who had only taken a breath.
    for target in ({"code": "en", "name": "English"}, {"code": "de", "name": "German"}):
        prompt = free_talk_prompt(target)
        assert "Looks like you didn't finish" not in prompt
        assert "شكلك ما كملت كلامك" not in prompt
    english = free_talk_prompt({"code": "en", "name": "English", "speech_code": "en"})
    assert (
        "Learner: Let's talk about. [paused here: this may be unfinished]\n"
        "Uzyra: [[WAIT]]\n"
        "Learner: People are free to. [long pause: they stopped mid-sentence and are still quiet]\n"
        "Uzyra: Free to…? Take your time."
    ) in english
    # Each call gets examples in its own language (an Arabic one was once copied after English).
    assert "Uzyra: عن شو؟ على راحتك." not in english
    german = free_talk_prompt({"code": "de", "name": "German", "speech_code": "de"})
    assert "Uzyra: عن شو؟ على راحتك." in german


def test_the_call_sends_the_note_only_in_free_talk():
    source = (ROOT / "bot.py").read_text(encoding="utf-8")
    assert "if raw_chat and maybe_unfinished(stop_path):" in source
    assert "long_pause=stop_path in LONG_PAUSE_PATHS" in source
    router = (ROOT / "rita_turn_router.py").read_text(encoding="utf-8")
    raw_branch = router[router.index("if self._raw:") : router.index('self.last_action = "pass"')]
    assert "with_pause_note(text)" in raw_branch
    assert "with_long_pause_note(text)" in raw_branch
