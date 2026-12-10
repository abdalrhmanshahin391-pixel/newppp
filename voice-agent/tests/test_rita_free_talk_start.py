"""A free conversation opens with Uzywa's welcome, and a grammar rule always goes on the board."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from rita_free_talk_prompt import WELCOME_BACK, free_talk_greeting, free_talk_prompt  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


def test_the_welcome_names_the_language_taught():
    assert free_talk_greeting({"code": "en"}) == (
        "أهلاً وسهلاً! أنا يوزيوا، معلّمتك للإنجليزي. عن شو بدك نحكي اليوم؟"
    )
    assert "معلّمتك للألماني." in free_talk_greeting({"code": "de"})
    # A language with no Jordanian name here: the welcome stays whole.
    assert free_talk_greeting({"code": "nl"}) == "أهلاً وسهلاً! أنا يوزيوا، معلّمتك. عن شو بدك نحكي اليوم؟"
    assert free_talk_greeting(None) == free_talk_greeting({"code": "en"})


def test_a_conversation_that_goes_on_is_welcomed_back():
    assert free_talk_greeting({"code": "en"}, resumed=True) == WELCOME_BACK


def test_the_welcome_is_said_once_uzyra_can_listen_in_a_free_conversation_only():
    source = (ROOT / "bot.py").read_text(encoding="utf-8")
    greet = source[source.index("async def greet_learner"):source.index("install_ready_gate(")]
    assert "if not free_conversation:\n            return" in greet
    assert 'tts.set_turn_language("ar")' in greet
    assert "await say_line(free_talk_greeting(target, resumed=bool(saved_history)))" in greet


def test_a_grammar_rule_is_never_explained_in_the_chat():
    prompt = free_talk_prompt({"code": "en", "name": "English"}, "side")
    answer = prompt[prompt.index("How to answer:"):prompt.index("Study questions")]
    # The opening rule no longer asks for the rule itself at the start of a reply.
    assert "(the fact, number, date or meaning)" in answer
    assert "always goes on the grammar board" in answer
    assert "Learner: Can you explain for and since?\nUzywa: I wrote the rule on the right.\n[[SHEET]]" in prompt
