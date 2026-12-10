"""A free-talk line the voice or the words left unfinished reaches the model with a short note
(rita_pause_note.py): a cut-off line is answered with [[WAIT]], a long quiet with help."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from rita_free_talk_prompt import free_talk_prompt
from rita_pause_note import (
    ANSWER_NOTE,
    LONG_PAUSE_NOTE,
    PAUSE_NOTE,
    is_repeat,
    joined_line,
    needs_note,
    maybe_unfinished,
    note_for,
    same_line,
    strip_notes,
    with_answer_note,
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
        "Uzywa: [[WAIT]]\n"
        "Learner: People are free to. [long pause: they stopped mid-sentence and are still quiet]\n"
        "Uzywa: Free to…? Take your time."
    ) in english
    # Each call gets examples in its own language (an Arabic one was once copied after English).
    assert "Uzywa: عن شو؟ على راحتك." not in english
    german = free_talk_prompt({"code": "de", "name": "German", "speech_code": "de"})
    assert "Uzywa: عن شو؟ على راحتك." in german


def test_the_call_sends_the_note_only_in_free_talk():
    source = (ROOT / "bot.py").read_text(encoding="utf-8")
    assert "if raw_chat and needs_note(stop_path, message.content):" in source
    assert "long_pause=stop_path in LONG_PAUSE_PATHS" in source
    router = (ROOT / "rita_turn_router.py").read_text(encoding="utf-8")
    raw_branch = router[router.index("if self._raw:") : router.index('self.last_action = "pass"')]
    assert "with_pause_note(text)" in raw_branch
    assert "with_long_pause_note(text)" in raw_branch


def test_a_question_or_a_greeting_never_gets_the_short_note():
    # 4 Dec 2026: «مرحبا كيف حالك» without a mark took the "unpunctuated" path, got the note, and
    # could be met with [[WAIT]]: the learner had to say it again.
    for line in ("مرحبا كيف حالك", "مرحبا، كيف حالك؟", "hi, how are you", "What do you mean?"):
        for path in ("period", "unpunctuated", "timeout", "net"):
            assert not needs_note(path, line), (path, line)
    assert needs_note("unpunctuated", "إيه كيف ممكن أحكي")
    assert needs_note("net", "Let's talk about.")
    assert needs_note("patience", "People are free to.")
    assert not needs_note("quick", "Let's talk about.")


def test_the_answer_note_replaces_any_other_and_is_stripped():
    noted = with_answer_note(f"مرحبا كيف حالك {PAUSE_NOTE}")
    assert noted == f"مرحبا كيف حالك {ANSWER_NOTE}"
    assert strip_notes(noted) == "مرحبا كيف حالك"
    assert ANSWER_NOTE in free_talk_prompt({"name": "English"})


def test_a_line_said_again_is_one_line():
    assert is_repeat(f"مرحبا، كيف حالك؟ {PAUSE_NOTE}", "مرحبا كيف حالك؟")
    assert is_repeat("How are you?", "how are you")
    assert not is_repeat("Let's talk about.", "Like democracy.")
    assert not is_repeat("How are you?", "")
    assert joined_line("مرحبا، كيف حالك؟", "مرحبا، كيف حالك؟") == "مرحبا، كيف حالك؟"
    assert joined_line("Let's talk about.", "Like democracy.") == "Let's talk about. Like democracy."
