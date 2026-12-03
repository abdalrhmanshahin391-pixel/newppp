"""A free-talk line the voice left unfinished reaches the model with a short note (rita_pause_note.py)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from rita_free_talk_prompt import free_talk_prompt  # noqa: E402
from rita_pause_note import PAUSE_NOTE, maybe_unfinished, same_line, with_pause_note  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


def test_only_the_paths_where_smart_turn_had_not_agreed_get_the_note():
    for path in ("period", "unpunctuated", "timeout"):
        assert maybe_unfinished(path)
    for path in ("smart", "quick", "short_phrase", None):
        assert not maybe_unfinished(path)


def test_the_note_is_added_once_after_the_words():
    line = "إيه، كيف ممكن أحكي."
    noted = with_pause_note(line)
    assert noted == f"{line} {PAUSE_NOTE}"
    assert with_pause_note(noted) == noted
    assert with_pause_note("  ") == "  "


def test_the_note_goes_only_on_the_same_line():
    assert same_line("I want  to", "I want to ")
    assert not same_line("I want to", "I want to go")
    assert not same_line(None, "I want to")


def test_the_free_talk_prompt_explains_the_note_and_marks_every_line():
    prompt = free_talk_prompt({"name": "German"})
    assert PAUSE_NOTE in prompt
    assert "شكلك ما كملت كلامك" in prompt
    assert "Mark every such line, short ones too" in prompt
    assert "Never ask this twice in a row" in prompt


def test_a_cut_off_line_is_asked_about_in_the_language_of_the_call():
    # In English practice the Arabic example was copied after an English line ("Let's talk about.").
    english = free_talk_prompt({"code": "en", "name": "English", "speech_code": "en"})
    assert "in the language you reply in" in english
    assert (
        "Learner: Let's talk about. [paused here: this may be unfinished]\n"
        "Uzyra: Looks like you didn't finish. What would you like to talk about?"
    ) in english
    assert "Uzyra: شكلك ما كملت كلامك، شو بدك تحكي؟" not in english
    german = free_talk_prompt({"code": "de", "name": "German", "speech_code": "de"})
    assert "Uzyra: شكلك ما كملت كلامك، شو بدك تحكي؟" in german


def test_the_call_sends_the_note_only_in_free_talk():
    source = (ROOT / "bot.py").read_text(encoding="utf-8")
    assert "if raw_chat and maybe_unfinished(stop_path):" in source
    router = (ROOT / "rita_turn_router.py").read_text(encoding="utf-8")
    raw_branch = router[router.index("if self._raw:") : router.index('self.last_action = "pass"')]
    assert "with_pause_note(text)" in raw_branch
