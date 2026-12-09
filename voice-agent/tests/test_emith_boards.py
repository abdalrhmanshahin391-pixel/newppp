"""A board in a free conversation takes Emith requests; with none left, the call goes on without
new boards (emith_boards.py, Dec 2026)."""

import asyncio
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from emith_boards import (
    BOARD_MESSAGE,
    BOARDS_OFF_NOTE,
    EmithBoards,
    board_message,
    board_ref,
    boards_off_at_start,
)

ROOT = Path(__file__).resolve().parents[1]
#: What the site accepts as a board's name (free-talk-control.server.ts).
SITE_REF = re.compile(r"^[A-Za-z0-9:_-]{8,120}$")
SESSION = "6f1c2a9e-3b4d-4e5f-8a7b-9c0d1e2f3a4b"


def test_boards_are_off_at_the_start_only_when_nothing_is_left():
    assert boards_off_at_start({"emith": {"unlimited": False, "left": 0}})
    assert not boards_off_at_start({"emith": {"unlimited": False, "left": 3}})
    # Unknown, unlimited or missing: boards stay on (each is still charged as it is written).
    assert not boards_off_at_start({"emith": {"unlimited": True, "left": 0}})
    assert not boards_off_at_start({"emith": {"unlimited": False, "left": None}})
    assert not boards_off_at_start({"emith": {"left": True}})
    assert not boards_off_at_start({"emith": "none"})
    assert not boards_off_at_start({})


def test_each_board_has_its_own_name_the_site_accepts():
    first, second = board_ref(SESSION, 1), board_ref(SESSION, 2)
    assert first != second
    assert SESSION in first
    assert SITE_REF.match(first) and SITE_REF.match(second)
    # Nothing outside the site's characters ever reaches it.
    assert SITE_REF.match(board_ref("a b/c?<script>", 7))
    assert SITE_REF.match(board_ref(None, 1))


def test_the_page_is_told_what_a_board_took():
    message = board_message(
        {
            "quotaProtocol": 1,
            "board": {
                "unlimited": False,
                "taken": 5,
                "left": 0,
                "bought": 240,
                "boardsOff": False,
                "repeated": False,
            },
        }
    )
    assert message == {
        "type": BOARD_MESSAGE,
        "unlimited": False,
        "taken": 5,
        "left": 0,
        "bought": 240,
        "boardsOff": False,
    }
    off = board_message({"board": {"taken": 2, "left": 0, "bought": 0, "boardsOff": True}})
    assert off["boardsOff"] and off["taken"] == 2
    # An admin is never turned off.
    assert not board_message({"board": {"unlimited": True, "boardsOff": True}})["boardsOff"]
    assert board_message({"quotaProtocol": 1}) is None
    assert board_message(None) is None


def test_a_board_is_charged_once_under_its_name_and_a_failure_is_tried_once_more():
    calls = []

    async def flaky(grant, action, **kwargs):
        calls.append((action, kwargs["ref"]))
        if len(calls) == 1:
            raise RuntimeError("quota_control_rejected")
        return {"quotaProtocol": 1, "board": {"taken": 5, "left": 10, "bought": 0}}

    boards = EmithBoards({"sessionId": SESSION}, charge=flaky, retry_after=0)
    message = asyncio.run(boards.charge())
    assert message["taken"] == 5
    # The retry uses the same name, so the site takes the requests once.
    assert calls == [("board", board_ref(SESSION, 1)), ("board", board_ref(SESSION, 1))]


def test_a_charge_that_keeps_failing_leaves_boards_on():
    async def down(grant, action, **kwargs):
        raise RuntimeError("down")

    boards = EmithBoards({"sessionId": SESSION}, charge=down, retry_after=0)
    assert asyncio.run(boards.charge()) is None
    assert boards.off is False


def test_the_note_is_added_once():
    boards = EmithBoards({"sessionId": SESSION})
    assert boards.turn_off() is True
    assert boards.turn_off() is False
    # Off from the start: the note is already in the call's first messages.
    assert EmithBoards({"sessionId": SESSION}, off=True).turn_off() is False


def test_the_note_stops_boards_and_points_to_the_top_up():
    assert "never write [[SHEET]]" in BOARDS_OFF_NOTE
    assert "top up" in BOARDS_OFF_NOTE
    assert "one or two short sentences" in BOARDS_OFF_NOTE


def test_a_call_with_nothing_left_starts_with_the_note_after_the_chat():
    import bot

    body = {
        "mode": "free_conversation",
        "board": "side",
        "targetLanguage": {"code": "en", "name": "English"},
    }
    history = [{"role": "user", "content": "hi"}, {"role": "assistant", "content": "hello"}]
    usual = bot.first_messages(body, history, lambda: "")
    off = bot.first_messages(
        {**body, "emith": {"unlimited": False, "left": 0}}, history, lambda: ""
    )
    # The same prompt and chat first (cached as in any call), then the note.
    assert off[: len(usual)] == usual
    assert off[len(usual) :] == [{"role": "system", "content": BOARDS_OFF_NOTE}]
    with_left = bot.first_messages(
        {**body, "emith": {"unlimited": False, "left": 40}}, history, lambda: ""
    )
    assert with_left == usual


def test_the_worker_charges_each_board_of_a_free_conversation():
    source = (ROOT / "bot.py").read_text(encoding="utf-8")
    setup = source[
        source.index("emith_boards = (") : source.index("sheet_splitter = RitaSheetSplitter(")
    ]
    # Only a free conversation: a lesson's chat also talks like one, but its sheet takes nothing.
    assert 'if free_conversation and isinstance(body.get("freeTalk"), dict)' in setup
    assert 'context.add_message({"role": "system", "content": BOARDS_OFF_NOTE})' in setup
    assert "await task.rtvi.send_server_message(message)" in setup
    stop = source[source.index('"on_assistant_turn_stopped"') : source.index("answered_turn = (")]
    assert "sheet = sheet_splitter.take_sheet()" in stop
    assert "asyncio.create_task(charge_board(emith_boards))" in stop
