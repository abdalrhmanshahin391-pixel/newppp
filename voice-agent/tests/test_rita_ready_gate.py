"""bot-ready waits until Uzyra can really hear (rita_ready_gate.py)."""

import asyncio

from rita_ready_gate import ReadyGate, install_ready_gate


class FakeRTVI:
    def __init__(self) -> None:
        self.sent: list[object] = []

    async def set_bot_ready(self, about=None) -> None:
        self.sent.append(about)


def run(coro):
    return asyncio.run(coro)


def test_bot_ready_waits_for_the_pipeline_and_the_learners_audio():
    async def scenario():
        rtvi, gate, released = FakeRTVI(), ReadyGate(timeout_secs=2), []
        install_ready_gate(rtvi, gate, lambda ready, ms, missing: released.append((ready, missing)))
        sending = asyncio.create_task(rtvi.set_bot_ready())
        await asyncio.sleep(0.02)
        assert rtvi.sent == []  # the client is ready, the recogniser is not
        gate.pipeline_started.set()
        await asyncio.sleep(0.02)
        assert rtvi.sent == []  # still no microphone captured
        gate.learner_audio.set()
        await sending
        assert rtvi.sent == [None]
        assert released == [(True, [])]

    run(scenario())


def test_a_slow_step_never_hangs_the_call():
    async def scenario():
        rtvi, gate, released = FakeRTVI(), ReadyGate(timeout_secs=0.05), []
        install_ready_gate(rtvi, gate, lambda ready, ms, missing: released.append((ready, missing)))
        gate.pipeline_started.set()
        await rtvi.set_bot_ready()
        assert rtvi.sent == [None]  # sent anyway, as before the gate
        assert released == [(False, ["learner_audio"])]

    run(scenario())


def test_every_ready_request_is_answered_and_details_pass_through():
    async def scenario():
        rtvi, gate = FakeRTVI(), ReadyGate(timeout_secs=1)
        install_ready_gate(rtvi, gate)
        gate.pipeline_started.set()
        gate.learner_audio.set()
        await rtvi.set_bot_ready()
        await rtvi.set_bot_ready(about={"library": "x"})
        assert rtvi.sent == [None, {"library": "x"}]

    run(scenario())
