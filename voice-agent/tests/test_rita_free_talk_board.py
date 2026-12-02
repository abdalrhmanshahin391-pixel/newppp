"""The free conversation's grammar board: one spoken line, the rule written after [[SHEET]] for the
page to lay out like a lesson guide, and the board's circle answered aloud (rita_free_talk_prompt)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from rita_free_talk_prompt import (  # noqa: E402
    BOARD_LINES,
    BOARD_LOOK,
    FREE_TALK_SETTINGS,
    board_side,
    free_talk_prompt,
)

ROOT = Path(__file__).resolve().parents[1]
ENGLISH = {"code": "en", "name": "English", "speech_code": "en"}


def test_her_one_line_says_where_the_board_is():
    beside = free_talk_prompt(ENGLISH, board="side")
    assert "هيني كتبتلك القاعدة على اليمين." in beside
    sheet = free_talk_prompt(ENGLISH, board="sheet")
    assert "هيني كتبتلك القاعدة على اللوح." in sheet and "على اليمين" not in sheet
    # An old page sends nothing: the board's place is not named as the right.
    assert free_talk_prompt(ENGLISH) == sheet
    assert board_side("") == board_side(None) == board_side("left") == "sheet"
    assert set(BOARD_LINES) == {"side", "sheet"}


def test_only_a_grammar_rule_gets_a_board_written_in_its_lines():
    prompt = free_talk_prompt({"code": "de", "name": "German", "speech_code": "de"}, "side")
    assert "Only when they ask you to explain a grammar rule" in prompt
    assert "Not for a word's meaning" in prompt
    assert "write [[SHEET]] on its own line" in prompt
    for line in ("# Title", "> One or two sentences", "## A section heading", "| Head | Head |",
                 "* Label:", "- A short rule", "= one or two examples", "! Watch out", "ع:"):
        assert line in prompt, line
    assert "in simple German" in prompt
    # The example shows the whole shape once.
    assert "[[SHEET]]\n# Present simple\n> We use" in prompt


def test_the_circle_is_answered_aloud_and_never_marked():
    prompt = free_talk_prompt(ENGLISH)
    for label in ("[بالعربي]", "[ليش هيك؟]", "[فكّك الجملة]", "[انتبه للغلطة]", "[جرّبها بصوتك]"):
        assert label in prompt, label
    assert "Such a line is a request, not their sentence: no [[OK]] or [[FIX]] for it." in prompt


def test_the_reply_has_room_for_a_board_and_says_look_at_the_board():
    assert FREE_TALK_SETTINGS["max_completion_tokens"] >= 2600
    assert BOARD_LOOK["ar"] == "شوف اللوح."
    source = (ROOT / "bot.py").read_text(encoding="utf-8")
    assert 'free_talk_prompt(parse_target_language(body), board=str(body.get("board", "")))' in source
    assert "BOARD_LOOK.get(state.reply_language()" in source
    sheet = (ROOT / "rita_sheet.py").read_text(encoding="utf-8")
    assert "MAX_SHEET_CHARS = 3200" in sheet
