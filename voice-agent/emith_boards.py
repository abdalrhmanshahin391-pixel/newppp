"""Emith requests for the boards Uzywa writes in a free conversation (Dec 2026).

A board (a grammar rule or a set of words after [[SHEET]]) is the long part of a call, so each one
takes Emith requests (EMITH_BOARD_REQUESTS on the site: 5). The site takes them once per board name
through the call's control endpoint (emith_board_take, 20261204100000_emith_topups_board_requests.sql):
the month's own first, then bought ones. With none left the call goes on; only new boards stop,
and the page offers a top-up. A charge that fails keeps boards on: our own error never takes a
board away from the learner.
"""

from __future__ import annotations

import asyncio
import re
from collections.abc import Awaitable, Callable
from typing import Any

#: The type of the page's message after each charged board (RitaRealtimeV3.tsx).
BOARD_MESSAGE = "rita-emith-board"

#: Told to Uzywa once the learner has no Emith requests left. A system note at the end of the
#: context, so the long prompt and the chat before it stay cached.
BOARDS_OFF_NOTE = (
    "The learner's Emith requests have run out, so there is no grammar board for the rest of this "
    "call: never write [[SHEET]] or a board again, whatever they ask. For a rule or a set of words, "
    "answer aloud in one or two short sentences instead (at most three words or examples). The "
    "first time, add one short line that the board needs Emith requests and that they can top up "
    "from the button on the page; do not repeat it after that."
)

_REF_SAFE = re.compile(r"[^A-Za-z0-9_-]")


def boards_off_at_start(body: dict[str, Any]) -> bool:
    """True when the call starts with no Emith requests left. The site sends `emith`: what is left
    of the month's and bought ones together. Unknown or unlimited: boards stay on."""
    emith = body.get("emith")
    if not isinstance(emith, dict) or emith.get("unlimited"):
        return False
    left = emith.get("left")
    return isinstance(left, (int, float)) and not isinstance(left, bool) and left <= 0


def board_ref(session_id: object, number: int) -> str:
    """The name a board is charged under: one per board of this call, the same on a retry."""
    session = _REF_SAFE.sub("", str(session_id))[:80] or "call"
    return f"board:{session}:{int(number)}"


def _count(value: object) -> int | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return max(0, int(value))


def board_message(reply: object) -> dict[str, Any] | None:
    """The page's message for a charged board, from the control endpoint's reply; None when the
    reply has no board in it."""
    board = reply.get("board") if isinstance(reply, dict) else None
    if not isinstance(board, dict):
        return None
    return {
        "type": BOARD_MESSAGE,
        "unlimited": bool(board.get("unlimited")),
        "taken": _count(board.get("taken")) or 0,
        "left": _count(board.get("left")),
        "bought": _count(board.get("bought")),
        "boardsOff": bool(board.get("boardsOff")) and not board.get("unlimited"),
    }


Charge = Callable[..., Awaitable[Any]]


class EmithBoards:
    """Charges each board of one free conversation and knows when boards are off."""

    def __init__(
        self,
        grant: dict[str, Any],
        *,
        off: bool = False,
        charge: Charge | None = None,
        retry_after: float = 1.0,
    ):
        self.grant = grant
        self.off = off
        self.boards = 0
        self._charge = charge
        self._retry_after = retry_after

    async def charge(self) -> dict[str, Any] | None:
        """Charge the board just written. Returns the page's message, or None when the charge could
        not be made (boards then stay as they were)."""
        self.boards += 1
        ref = board_ref(self.grant.get("sessionId"), self.boards)
        charge = self._charge
        if charge is None:
            from free_talk_guard import control as charge
        for attempt in range(2):
            try:
                message = board_message(await charge(self.grant, "board", ref=ref))
            except Exception:  # noqa: BLE001 - any failure keeps boards on
                message = None
            if message is not None:
                return message
            if attempt == 0:
                await asyncio.sleep(self._retry_after)
        return None

    def turn_off(self) -> bool:
        """Boards off from now on; True only the first time (when the note is to be added)."""
        if self.off:
            return False
        self.off = True
        return True
