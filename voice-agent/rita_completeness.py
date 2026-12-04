"""Heuristic: does a final transcript read like a finished utterance?

Used only to bound the wait when Smart Turn answers INCOMPLETE for text that is
clearly complete (a real iPad session lost ~1.6 s on "Hey, how are you?").
It is deliberately conservative: terminal punctuation is required, and anything
that trails off, ends on a connective, or is a lone word is treated as unfinished
so genuine hesitation keeps the long safety net.
"""

from __future__ import annotations

import re
from enum import StrEnum

from rita_dialogue_acts import Act, classify

TERMINAL_MARKS = (".", "?", "!", "؟", "。")
TRAILING_OFF = ("...", "…", ",", "،", ";", "؛", ":", "-", "–", "—")
QUESTION_MARKS = ("?", "؟")

# Words after which a sentence is almost never finished (Arabic, German, English).
CONTINUATION_WORDS = frozenset(
    {
        # English
        "and", "but", "or", "so", "because", "that", "which", "who", "if", "when", "while",
        "to", "the", "a", "an", "of", "with", "for", "um", "uh", "like",
        # Arabic
        "و", "لكن", "بس", "او", "أو", "ثم", "يعني", "انو", "إنو", "أنو", "لأن", "لانو", "لأنه",
        "لما", "عشان", "كأنه", "زي", "بدي", "ما", "مش", "مو", "اللي", "الي", "في", "على", "مع",
        "عن", "من", "الى", "إلى", "إنه", "انه", "أنه", "إذا", "اذا", "لو", "حتى", "عند", "بين",
        # German
        "und", "aber", "oder", "dass", "weil", "also", "wenn", "der", "die", "das", "ein",
        "eine", "mit", "für", "äh", "ähm",
    }
)

# Words a spoken sentence rarely ends on, but that can close a question ("What are you talking
# about?"). They block a turn only when it ends with a full stop or nothing: Soniox puts a stop at
# every breath, so "Things that happen in." is a pause, not an end.
STOP_ONLY_CONTINUATION_WORDS = frozenset(
    {"in", "about", "at", "from", "into", "than", "as", "by", "my", "your", "our", "their", "some", "any"}
)

_WORD = re.compile(r"[\w']+", re.UNICODE)

COMPLETE_SHORT_ACTS = frozenset(
    {
        Act.STOP, Act.NO, Act.YES, Act.DONT_KNOW, Act.UNDERSTOOD, Act.CONTINUE, Act.REPEAT,
        Act.CORRECTION,
    }
)

# Thinking sounds: a turn made only of these, or ending on one, is never finished.
HESITATION_WORDS = frozenset(
    {
        "أمم", "امم", "اممم", "إمم", "يعني", "استنى", "استني", "لحظة", "ثانية", "هم", "مم",
        "um", "uh", "er", "erm", "hmm", "hm", "äh", "ähm", "moment",
    }
)

# Sounds that show the learner is still searching for words. A session with several of them waits
# longer before a turn is committed (LiveKit's "dynamic" and OpenAI's eagerness=low idea).
THINKING_SOUNDS = frozenset(
    {"أمم", "امم", "اممم", "إمم", "هم", "مم", "um", "uh", "er", "erm", "hmm", "hm", "äh", "ähm"}
)

#: A thinking sound stretched as long as the learner held it, as the recogniser writes it: «آآ»,
#: «اااا», «إإإ», «ءء», «ممم», «امممم», «هممم», "umm", "uhh", "hmmm", "mmm", "err", "aah", "ahh",
#: "ähhm". «آه» ("yes") and a plain "ah" are not in it: they are answers, not a search for words.
_STRETCHED_THINKING_SOUND = re.compile(
    r"[اآأإ]{2,}|ء{2,}|[اآأإ]*م{2,}|هم{2,}"
    r"|u+[hm]+|e+r+m*|h+m+|m{2,}|a{2,}h*|ah{2,}|ä+h+m*|ö+h*m+"
)


def is_thinking_sound(word: str) -> bool:
    """One word that is only a thinking sound, short ("um", «أمم») or stretched («آآ», "hmmm")."""

    folded = (word or "").casefold()
    return folded in THINKING_SOUNDS or bool(_STRETCHED_THINKING_SOUND.fullmatch(folded))


def is_hesitation(word: str) -> bool:
    """A thinking sound or a hesitation word («يعني», "moment")."""

    return (word or "").casefold() in HESITATION_WORDS or is_thinking_sound(word)


# Short, self-contained spoken turns which STT providers commonly finalize without
# punctuation. Keep this deliberately finite: arbitrary two-word fragments must
# still fall through to Smart Turn / the controller safety timeout.
SHORT_COMPLETE_PHRASES = frozenset(
    {
        "مرحبا",
        "أهلا",
        "اهلا",
        "ألو",
        "الو",
        "ألو مرحبا",
        "الو مرحبا",
        "كيف حالك",
        "شو الأخبار",
        "شو الاخبار",
        "صباح الخير",
        "مساء الخير",
        "hi",
        "hello",
        "hey",
        "hi there",
        "hello there",
        "how are you",
        "hallo",
        "guten morgen",
        "guten tag",
        "wie gehts",
        "wie geht es",
    }
)


# --------------------------------------------------------------------------- where a turn stops
# Learners stop mid-sentence to breathe or to find the next word ("People are free to." … "vote").
# Soniox closes a segment at every such pause and puts a full stop on it, so the words alone have to
# show that the sentence is still open. These lists decide how long Uzyra waits (rita_turn_policy).

#: Words a spoken sentence almost never ends on. Stopping on one means the learner is mid-sentence,
#: whatever the voice sounds like.
HANGING_WORDS = frozenset(
    {
        # English
        "the", "a", "an", "of", "and", "or", "but", "because", "with", "my", "your", "our",
        "their", "its", "very", "than", "if", "although", "unless", "whether", "into", "onto",
        # Arabic
        "و", "او", "أو", "ثم", "انو", "إنو", "أنو", "انه", "إنه", "أنه", "لأنو", "لانو", "لأنه",
        "لانه", "لأن", "لان", "عشان", "علشان", "مشان", "اللي", "الي", "إللي", "إذا", "اذا", "لو",
        "كإنو", "زي", "متل", "مثل", "على", "عن", "مع", "بين", "عند",
        # German
        "und", "dass", "weil", "der", "dem", "den", "des", "ein", "eine", "einen", "einem", "für",
        "von", "obwohl",
    }
)

#: Words a sentence can end on ("I like that.", "Yes, I want to.", «ما في.»), but that usually mean
#: the learner stopped mid-sentence. They count only when the voice did not sound finished either
#: (Smart Turn below SOFT_HANGING_MAX_PROBABILITY). Endings a learner often means as finished
#: ("I think so.", "Thank you.", "I can.", «وأنا كمان.», «نحكي بعدين.», «عادي يعني.») are left out on
#: purpose.
SOFT_HANGING_WORDS = frozenset(
    {
        # English
        "to", "that", "for", "from", "about", "like", "when", "while", "which", "who", "where",
        "is", "are", "was", "were", "am", "be", "in", "on", "at", "by", "as", "then", "also",
        "just", "really", "maybe", "i", "we", "they", "he", "she", "think",
        # Arabic
        "بس", "ما", "مش", "مو", "في", "من", "الى", "إلى", "بدي", "كان", "كانت", "هو", "هي",
        "انا", "أنا", "احنا", "إحنا", "لما", "حتى",
        # German
        "die", "das", "mit", "zu", "aber", "oder", "wenn", "ich", "ist", "sind", "war", "habe",
        "hat",
    }
)

#: Below this, Smart Turn has not heard a finished voice; a soft word then counts as hanging.
SOFT_HANGING_MAX_PROBABILITY = 0.7

#: "I want to." / "I have to." / "I'd love to.": a whole answer, not a sentence cut off.
_TO_AFTER = frozenset(
    {
        "want", "wants", "wanted", "have", "has", "had", "need", "needs", "love", "like", "going",
        "used", "got", "try", "tried", "able", "ought", "hope", "plan", "planning", "would",
        "wanna", "supposed",
    }
)
#: "I know that." / "I love that.": "that" is the thing, not the start of a clause.
_THAT_AFTER = frozenset(
    {
        "know", "knew", "like", "love", "hate", "did", "do", "does", "said", "say", "saw", "see",
        "heard", "hear", "mean", "meant", "think", "thought", "remember", "need", "want", "liked",
        "loved", "is", "was", "about", "of", "with", "for", "all", "just", "after", "before",
    }
)

#: Sounds and words of someone still thinking or asking for a moment ("um", «أمم», «استنى»).
#: A turn ending on one is never finished, however short it is. Stretched sounds («آآ», "hmmm")
#: count too (is_thinking_sound).
STILL_THINKING_WORDS = THINKING_SOUNDS | frozenset({"استنى", "استني", "لحظة"})

#: Fillers before "like" at the end of a line: "I mean, like." / "It was, like." are a search for
#: the next words, not a finished sentence ("I like." / "the one I like." are left alone).
_LIKE_FILLER_BEFORE = frozenset({"mean", "just", "it's", "was", "is", "so"})

#: A sentence has to have started before its end can hang: "To." or "The." alone are answers to an
#: exercise, not a sentence cut off.
MIN_HANGING_WORDS = 3


class Ending(StrEnum):
    """How a learner's turn stops, read from its words (and, for soft words, the voice)."""

    #: it ends on a thinking sound ("um", «أمم») or «استنى»: the learner is still searching
    THINKING = "thinking"
    #: it stops in the middle of a sentence ("People are free to.", "The aspect that.")
    HANGING = "hanging"
    #: anything else: Smart Turn and the existing waits decide
    OPEN = "open"


def ending_of(text: str, voice_probability: float | None = None) -> Ending:
    """Read where the learner's turn so far stops. `text` is the whole turn, all its segments.

    `voice_probability` is Smart Turn's probability that the voice finished (None when unknown).
    A question or an exclamation is never hanging: the recogniser heard it end.
    """

    cleaned = (text or "").strip()
    words = _WORD.findall(cleaned)
    if not words:
        return Ending.OPEN
    last = words[-1].casefold()
    if last in STILL_THINKING_WORDS or is_thinking_sound(last):
        return Ending.THINKING
    if cleaned.endswith(QUESTION_MARKS + ("!",)) or len(words) < MIN_HANGING_WORDS:
        return Ending.OPEN
    if last in HANGING_WORDS or _ends_on_filler_like(cleaned, words):
        return Ending.HANGING
    voice_unsure = voice_probability is None or voice_probability < SOFT_HANGING_MAX_PROBABILITY
    if not voice_unsure:
        return Ending.OPEN
    before = words[-2].casefold()
    if (last == "to" and before in _TO_AFTER) or (last == "that" and before in _THAT_AFTER):
        return Ending.OPEN
    if last in SOFT_HANGING_WORDS or cleaned.endswith(TRAILING_OFF):
        return Ending.HANGING
    return Ending.OPEN


def _ends_on_filler_like(cleaned: str, words: list[str]) -> bool:
    """ "I mean, like." / "so, like": "like" used as a filler at the end of the line."""

    if words[-1].casefold() != "like":
        return False
    before_like = cleaned[: cleaned.casefold().rfind("like")].rstrip()
    return before_like.endswith((",", "،")) or words[-2].casefold() in _LIKE_FILLER_BEFORE


def looks_complete(text: str) -> bool:
    """True when the transcript is long enough, punctuated as finished, and not mid-clause."""

    cleaned = (text or "").strip()
    if len(cleaned) < 3:
        return False
    if cleaned.endswith(TRAILING_OFF):
        return False
    if not cleaned.endswith(TERMINAL_MARKS):
        return False

    words = _WORD.findall(cleaned)
    if not words:
        return False
    if len(words) < 2 and not cleaned.endswith(QUESTION_MARKS):
        # One word is rarely a finished turn, except a clear command or answer such as
        # "خلص." or "نوب.": those commit quickly instead of waiting for the long timer.
        return classify(cleaned).act in COMPLETE_SHORT_ACTS
    last = words[-1].casefold()
    if is_hesitation(last) or all(is_hesitation(word) for word in words):
        return False
    if last in CONTINUATION_WORDS:
        return False
    return not (last in STOP_ONLY_CONTINUATION_WORDS and not cleaned.endswith(QUESTION_MARKS + ("!",)))


def thinking_sound_count(text: str) -> int:
    """How many thinking sounds ("um", "äh", "أمم") the transcript contains."""

    return sum(1 for word in _WORD.findall(text or "") if is_thinking_sound(word))


def ends_on_hesitation(text: str) -> bool:
    """True when the learner trailed off on a thinking sound ("… أمم", "so, um…").

    The turn router holds such a turn instead of answering it.
    """

    words = _WORD.findall((text or "").strip())
    return bool(words) and is_hesitation(words[-1])


def looks_complete_unpunctuated(text: str) -> bool:
    """A final transcript with no closing mark that still reads as a finished sentence.

    Speech recognisers often leave the mark off short Arabic turns. Those turns used to wait for
    the 1.5 s safety net. This is stricter than `looks_complete`: at least three words, nothing
    trailing off, and not ending on a connective or a thinking sound.
    """

    cleaned = (text or "").strip()
    if len(cleaned) < 8 or cleaned.endswith(TRAILING_OFF) or cleaned.endswith(TERMINAL_MARKS):
        return False
    words = _WORD.findall(cleaned)
    if len(words) < 3:
        return False
    last = words[-1].casefold()
    return (
        not is_hesitation(last)
        and last not in CONTINUATION_WORDS
        and last not in STOP_ONLY_CONTINUATION_WORDS
    )


def looks_complete_short_unpunctuated(text: str) -> bool:
    """True only for a small allow-list of complete greetings and check-ins.

    These are especially common as the first learner turn. Soniox may finalize
    them without punctuation, and waiting for the generic 1.5 s safety timeout
    makes the first response feel broken. An allow-list avoids prematurely
    committing ordinary two-word fragments such as ``بدي أروح``.
    """

    words = [word.casefold() for word in _WORD.findall((text or "").strip())]
    return _covered_by_greetings(words, MAX_GREETINGS_IN_A_LINE)


#: «مرحبا كيف حالك» and "hi, how are you" are two greetings in one breath; three at most.
MAX_GREETINGS_IN_A_LINE = 3
_GREETINGS = frozenset(phrase.casefold() for phrase in SHORT_COMPLETE_PHRASES)
_GREETING_MAX_WORDS = max(len(phrase.split()) for phrase in SHORT_COMPLETE_PHRASES)


def _covered_by_greetings(words: list[str], parts_left: int) -> bool:
    """The words are one to `parts_left` greetings from the allow-list, one after another."""

    if not words or parts_left <= 0:
        return False
    for size in range(1, min(_GREETING_MAX_WORDS, len(words)) + 1):
        if " ".join(words[:size]) in _GREETINGS and (
            size == len(words) or _covered_by_greetings(words[size:], parts_left - 1)
        ):
            return True
    return False


def reads_finished(text: str) -> bool:
    """A question, an exclamation or a greeting: the learner is done, however the voice sounded.

    Such a line never gets the "may be unfinished" note and is never left unanswered.
    """

    cleaned = (text or "").strip()
    if not _WORD.findall(cleaned):
        return False
    if cleaned.endswith(QUESTION_MARKS + ("!",)):
        return ending_of(cleaned) is Ending.OPEN
    return looks_complete_short_unpunctuated(cleaned)
