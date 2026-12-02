"""What the speech recogniser is told (Dec 2026): every language in its own script, no lean
towards Arabic, and nothing that asks for English or German in Arabic letters."""

from pathlib import Path

from rita_free_talk_prompt import free_talk_prompt
from rita_target_language import stt_speech_context

ROOT = Path(__file__).resolve().parents[1]


def test_each_language_is_written_in_its_own_script():
    languages, speech = stt_speech_context({"code": "de", "name": "German", "speech_code": "de"})
    assert languages == "Jordanian Arabic, German and English"
    assert "Arabic is written in Arabic letters" in speech
    assert "German and English always in Latin letters" in speech
    assert "inside one sentence" in speech
    _, other = stt_speech_context({"code": "ru", "name": "Russian", "speech_code": "ru"})
    assert "Russian in its own script" in other and "Russian and English always" not in other


def test_the_worker_no_longer_asks_for_english_in_arabic_letters():
    source = (ROOT / "bot.py").read_text(encoding="utf-8")
    start = source.index("context=SonioxContextObject(")
    block = source[start : source.index("),\n        ),\n    )", start)]
    assert "Arabic letters" not in block
    assert 'key="dialect"' not in block
    # English words in Arabic spelling are not offered to the recogniser as terms.
    for spelled in ('"ستوب"', '"أوكي"', '"نوب"'):
        assert spelled not in block
    for word in ('"stop"', '"okay"', '"nope"', '"خلص"', '"وقفي"'):
        assert word in block
    assert 'STT_MODEL = "stt-rt-v6"' in source


def test_free_conversation_answers_in_the_learners_language():
    prompt = free_talk_prompt({"code": "de", "name": "German", "speech_code": "de"})
    assert "Answer in the language the learner speaks to you" in prompt
    assert "Explanations, meanings and corrections are in Arabic" not in prompt
    assert "[[OK]]" in prompt and "[[FIX]]" in prompt
    source = (ROOT / "bot.py").read_text(encoding="utf-8")
    assert 'call_language = "en" if english_practice else "automatic"' in source
    english = free_talk_prompt({"code": "en", "name": "English", "speech_code": "en"})
    assert "Reply in English, including to Arabic or mixed input" in english
    assert "Lamine Yamal" in english
