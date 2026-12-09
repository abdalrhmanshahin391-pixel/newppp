"""The chat beside a lesson's guide talks and listens like the free conversation (Dec 2026).

The learner found the lesson's chat stiff next to the free conversation: it called them «حابب»,
answered half sentences and met "what do you like?" with another lesson question. It now has the
free conversation's voice, length and listening, with the lesson on top."""

import asyncio
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import bot  # noqa: E402
from rita_free_talk_prompt import ANSWER_LENGTH, LISTENING, STUDY_OR_CHAT, answer_care  # noqa: E402
from rita_study_prompt import (  # noqa: E402
    explain_changed_note,
    explain_line,
    study_talk_prompt,
)
from rita_study_voice import ACTIONS, StudyVoice  # noqa: E402

BODY = {
    "mode": "study_lesson",
    "language": "ar",
    "study": {
        "lessonId": "00000000-0000-0000-0000-000000000001",
        "title": "Simple present affirmative statements",
        "sections": [
            {"id": "s1", "heading": "Form", "terms": ["base form"]},
            {"id": "s2", "heading": "Spelling", "terms": ["-es"]},
        ],
        "objectives": ["Make affirmative statements in the simple present"],
    },
}
ENGLISH = {"code": "en", "name": "English", "speechCode": "en"}


def fixed_part(prompt: str) -> str:
    return prompt.split("THE LESSON NOW", 1)[0]


def test_it_shares_the_free_conversations_voice_length_and_listening():
    prompt = study_talk_prompt(ENGLISH, StudyVoice.from_body(BODY), "ar")
    for piece in (ANSWER_LENGTH, LISTENING, STUDY_OR_CHAT, answer_care("English")):
        assert piece in prompt
    # The free conversation's [[WAIT]] for a line cut off mid-thought.
    assert "answer only [[WAIT]]" in prompt
    assert "Uzyra: [[WAIT]]" in prompt
    # None of the old tutor prompt and its notes.
    for old in ("TURN NOTE", "LESSON PAGE NOTE", "CONVERSATION CONTINUITY", "SESSION STATE"):
        assert old not in prompt
    # No mark on the learner's line here: that is the free conversation's sentence panel.
    assert "[[OK]]" not in prompt and "[[FIX]]" not in prompt


def test_the_lesson_and_its_parts_are_there_and_the_guide_is_never_read_aloud():
    prompt = study_talk_prompt(ENGLISH, StudyVoice.from_body(BODY), "ar")
    assert "Lesson: Simple present affirmative statements" in prompt
    assert "- s1 Form (terms: base form)" in prompt
    assert "Make affirmative statements in the simple present" in prompt
    assert "Never read the guide aloud" in prompt
    assert "«خلّينا نرجع للدرس»" in prompt
    assert "Explain in simple spoken Jordanian Arabic" in prompt


def test_uzyras_example_lines_never_speak_to_the_learner_with_gender():
    prompt = study_talk_prompt(ENGLISH, StudyVoice.from_body(BODY), "ar")
    spoken = "\n".join(line for line in prompt.splitlines() if line.startswith("Uzyra:"))
    assert spoken
    for word in ("حابب", "حابة", "إنتَ", "إنتِ", "جاهزة", "شاطر", "فيك"):
        assert word not in spoken


def test_what_changes_during_the_call_comes_last():
    voice = StudyVoice.from_body(BODY)
    before = study_talk_prompt(ENGLISH, voice, "ar")
    voice.set_focus({"section": "s2", "text": "Spelling"})
    voice.take_action({"request_id": "r1", "action": "why_form", "quote": "works", "context": "She works every day."})
    after = study_talk_prompt(ENGLISH, voice, "ar")
    assert fixed_part(after) == fixed_part(before)
    tail = after.split("THE LESSON NOW", 1)[1]
    assert "Part in view: s2: Spelling" in tail
    assert "[ليش هيك؟] «works»" in tail
    assert ACTIONS["why_form"] in tail
    assert "She works every day." in tail
    assert "the guide text around it" in tail


def test_a_request_about_her_own_answer_says_where_it_comes_from():
    voice = StudyVoice.from_body(BODY)
    voice.take_action({"request_id": "r1", "action": "explain_reply", "quote": "base form", "context": "x"})
    assert "your own earlier answer" in study_talk_prompt(ENGLISH, voice, "ar")


def test_while_the_learner_practises_on_the_screen_she_stays_quiet():
    voice = StudyVoice.from_body(BODY)
    voice.set_state({"state": "practicing"})
    tail = study_talk_prompt(ENGLISH, voice, "ar").split("THE LESSON NOW", 1)[1]
    assert "Anything else gets [[WAIT]] alone." in tail
    voice.set_state({"state": "reading"})
    assert "[[WAIT]]" not in study_talk_prompt(ENGLISH, voice, "ar").split("THE LESSON NOW", 1)[1]


def test_the_explanation_language_follows_the_learners_choice():
    assert explain_line("ar", "German").startswith("Explain in simple spoken Jordanian Arabic")
    assert explain_line("en", "German").startswith("Explain in simple English")
    assert explain_line("automatic", "German").startswith("Answer in the language the learner speaks")
    assert "in German stay in German" in explain_line("ar", "German")
    assert "in English" in explain_changed_note("en")
    assert "language they speak" in explain_changed_note("automatic")


def test_the_lesson_chat_starts_with_its_prompt_and_no_opener():
    messages = bot.first_messages(BODY, [], lambda: "LESSON")
    assert messages == [{"role": "system", "content": "LESSON"}]


def test_the_worker_runs_the_lesson_chat_like_a_free_conversation():
    source = (ROOT / "bot.py").read_text(encoding="utf-8")
    assert "lesson_chat = study_enabled(body)" in source
    assert "raw_chat = free_conversation or lesson_chat" in source
    # Its own prompt, rebuilt only when the page says something changed.
    assert "return study_talk_prompt(target, study_voice, explain[\"choice\"])" in source
    assert re.search(r"if lesson_chat and messages and messages\[0\]\.get\(\"role\"\) == \"system\":\n\s+messages\[0\]\[\"content\"\] = lesson_prompt\(\)", source)
    # A lesson's sheet under her words is never charged as a free conversation's board, and its
    # look-below line is not "look at the board".
    assert 'if free_conversation and isinstance(body.get("freeTalk"), dict)' in source
    assert "if free_conversation\n" in source
    # A request from the page is never joined to the learner's last line.
    assert "router.forget_join()" in source


def test_a_request_from_the_page_is_never_joined_to_the_last_line():
    from pipecat.frames.frames import LLMContextFrame
    from pipecat.processors.aggregators.llm_context import LLMContext
    from pipecat.tests.utils import run_test

    from rita_state import RitaSessionState
    from rita_turn_router import RitaTurnRouter, RouterMode

    router = RitaTurnRouter(
        state=RitaSessionState(),
        prepare_turn=lambda text: None,
        language_of_turn=lambda: "ar",
        mode=RouterMode.ON,
        raw=True,
    )
    context = LLMContext(
        [
            {"role": "system", "content": "x"},
            {"role": "user", "content": "بدي أسألك عن"},
            {"role": "user", "content": "[اشرحلي] «are»"},
        ]
    )
    router.join_next_with_previous()
    router.forget_join()
    asyncio.run(run_test(router, frames_to_send=[LLMContextFrame(context=context)]))
    assert [m["content"] for m in context.get_messages()[1:]] == ["بدي أسألك عن", "[اشرحلي] «are»"]
