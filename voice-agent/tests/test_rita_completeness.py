import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from rita_completeness import (
    ends_on_hesitation,
    looks_complete,
    looks_complete_unpunctuated,
    thinking_sound_count,
)


class LooksCompleteTests(unittest.TestCase):
    def test_the_failed_real_ipad_utterance_counts_as_complete(self):
        self.assertTrue(looks_complete("Hey, how are you?"))

    def test_complete_questions_and_statements_in_three_languages(self):
        for text in (
            "What does Guten Morgen mean?",
            "شو معنى صباح الخير بالألماني؟",
            "Wie sage ich das auf Deutsch?",
            "I want to practise ordering food.",
            "بدي أتدرب على المحادثة.",
            "Yes?",
        ):
            with self.subTest(text=text):
                self.assertTrue(looks_complete(text))

    def test_unfinished_speech_keeps_the_long_safety_net(self):
        for text in (
            "How are you",  # no terminal punctuation
            "I want to, um",
            "I think that.",  # ends on a connective
            "ich habe eine Frage, aber",
            "بدي أسألك عن...",
            "Well,",
            "Okay.",  # a single word statement
            "and",
            "",
            "   ",
        ):
            with self.subTest(text=text):
                self.assertFalse(looks_complete(text))

    def test_trailing_off_marks_are_never_complete(self):
        for text in ("So what I wanted to say…", "Let me think...", "Because:"):
            with self.subTest(text=text):
                self.assertFalse(looks_complete(text))


class RealTurnsFromTheLongConversationTests(unittest.TestCase):
    """Turns that Soniox ended with a stop although the learner was only breathing."""

    def test_sentences_cut_on_a_connective_are_not_complete(self):
        for text in (
            "المفروض إنه.",
            "Äh. What do you know about the— Things that happen in.",
            "Tell me about.",
            "I was looking at.",
            "ما بعرف إذا.",
        ):
            with self.subTest(text=text):
                self.assertFalse(looks_complete(text))

    def test_a_question_may_end_on_a_preposition(self):
        for text in ("What are you talking about?", "Where is it from?"):
            with self.subTest(text=text):
                self.assertTrue(looks_complete(text))

    def test_unpunctuated_text_ending_on_a_preposition_is_unfinished(self):
        self.assertFalse(looks_complete_unpunctuated("things that happen in"))
        self.assertTrue(looks_complete_unpunctuated("things that happen today"))

    def test_thinking_sounds_are_counted(self):
        self.assertEqual(thinking_sound_count("Äh. I want, um, to go"), 2)
        self.assertEqual(thinking_sound_count("يعني أنا حاب نحكي"), 0)


class ShortCommandsAndThinkingSoundsTests(unittest.TestCase):
    def test_clear_one_word_commands_and_answers_commit_quickly(self):
        for text in ("خلص.", "وقفي.", "نوب.", "نعم.", "فهمت.", "Stop.", "Nope.", "مش عارف."):
            with self.subTest(text=text):
                self.assertTrue(looks_complete(text))

    def test_thinking_sounds_never_complete_a_turn(self):
        for text in ("أمم.", "يعني.", "Um.", "أمم. يعني.", "I want to, um.", "بدي أسأل، أمم."):
            with self.subTest(text=text):
                self.assertFalse(looks_complete(text))
        self.assertTrue(ends_on_hesitation("بدي أسأل أمم"))
        self.assertFalse(ends_on_hesitation("بدي أسأل عن الدرس"))

    def test_a_bare_acknowledgement_is_still_not_a_finished_turn(self):
        for text in ("آه.", "تمام.", "Okay."):
            with self.subTest(text=text):
                self.assertFalse(looks_complete(text))



class StretchedSoundsAndGreetingsTests(unittest.TestCase):
    """The iPad call of 4 Dec 2026: «آآ» was answered at once, «مرحبا كيف حالك» had to be repeated."""

    def test_a_stretched_thinking_sound_holds_the_turn(self):
        from rita_completeness import Ending, ending_of, is_thinking_sound

        for text in (".آآ", "آآ.", "اااا", "إإإ", "ممم.", "امممم", "Umm.", "Uhh", "Hmmm.", "mmm",
                     "Ahh.", "err", "Ähhm.", "So I think, umm.", "أنا بدي، آآ."):
            self.assertIs(ending_of(text, 0.95), Ending.THINKING, text)
        self.assertTrue(is_thinking_sound("آآ"))
        self.assertEqual(thinking_sound_count("آآ، يعني، hmmm"), 2)
        self.assertTrue(ends_on_hesitation("I want, umm"))

    def test_answers_that_sound_alike_are_not_thinking(self):
        from rita_completeness import Ending, ending_of, is_thinking_sound

        for word in ("آه", "اه", "ah", "am", "um-hum", "عم", "ما", "me", "ear", "harm", "aha"):
            self.assertFalse(is_thinking_sound(word), word)
        self.assertIs(ending_of("آه.", 0.95), Ending.OPEN)
        self.assertIs(ending_of("Ah, I see.", 0.95), Ending.OPEN)

    def test_like_as_a_filler_at_the_end_hangs(self):
        from rita_completeness import Ending, ending_of

        self.assertIs(ending_of("I mean, like.", 0.95), Ending.HANGING)
        self.assertIs(ending_of("It was just like.", 0.95), Ending.HANGING)
        self.assertIs(ending_of("This is the one I like.", 0.95), Ending.OPEN)
        self.assertIs(ending_of("What is it like?", 0.2), Ending.OPEN)

    def test_two_greetings_in_one_breath_are_a_finished_turn(self):
        from rita_completeness import looks_complete_short_unpunctuated, reads_finished

        for text in ("مرحبا كيف حالك", "مرحبا، كيف حالك", "ألو مرحبا كيف حالك", "hi, how are you",
                     "Hello there how are you", "hey hi"):
            self.assertTrue(looks_complete_short_unpunctuated(text), text)
            self.assertTrue(reads_finished(text), text)
        for text in ("بدي أروح", "مرحبا بدي أحكي عن", "hi I want to", "مرحبا مرحبا مرحبا مرحبا"):
            self.assertFalse(looks_complete_short_unpunctuated(text), text)

    def test_a_question_reads_finished_but_a_cut_off_line_does_not(self):
        from rita_completeness import reads_finished

        self.assertTrue(reads_finished("What do you mean?"))
        self.assertTrue(reads_finished("شو يعني ديمقراطية؟"))
        self.assertFalse(reads_finished("Let's talk about."))
        self.assertFalse(reads_finished("أنا بدي أحكي عن"))
        self.assertFalse(reads_finished(""))

if __name__ == "__main__":
    unittest.main()


class UnpunctuatedTurnTests(unittest.TestCase):
    def test_a_finished_looking_turn_without_a_mark(self):
        from rita_completeness import looks_complete_unpunctuated as f

        self.assertTrue(f("كيف بدي أحكي صباح الخير بالألماني"))
        self.assertTrue(f("ich möchte einen Shawarma bitte"))

    def test_unfinished_or_too_short_turns_keep_the_long_wait(self):
        from rita_completeness import looks_complete_unpunctuated as f

        for text in ("شو يعني", "بدي أروح على", "أنا بدي يعني", "كيف بدي أحكي،", "كيف بدي أحكي…", "كيف الحال؟", "أمم"):
            self.assertFalse(f(text), text)

    def test_real_arabic_continuations_are_not_committed_early(self):
        from rita_completeness import looks_complete_unpunctuated as f

        for text in ("أنا ما", "المشكلة مش", "بدي أشرح لأنه", "صار معي لما", "هو كأنه", "أنا بدي"):
            with self.subTest(text=text):
                self.assertFalse(f(text))

    def test_short_first_turn_greetings_commit_without_punctuation(self):
        from rita_completeness import looks_complete_short_unpunctuated as f

        for text in (
            "ألو مرحبا",
            "كيف حالك",
            "صباح الخير",
            "Hello",
            "How are you",
            "Guten Morgen",
            "Wie gehts",
        ):
            self.assertTrue(f(text), text)

    def test_short_fragments_and_hesitations_do_not_commit_early(self):
        from rita_completeness import looks_complete_short_unpunctuated as f

        for text in ("بدي أروح", "شو يعني", "أنا بدي", "ألو يعني", "أمم", "because I"):
            self.assertFalse(f(text), text)


from rita_completeness import Ending, ending_of  # noqa: E402

UNSURE = 0.3  # Smart Turn did not hear a finished voice
SURE = 0.95


class EndingTests(unittest.TestCase):
    """Where a turn stops decides how patient Uzywa is (rita_turn_policy.py)."""

    def test_the_two_lines_she_cut_off_on_the_ipad_are_mid_sentence(self):
        # Dec 2026: "The aspect that." and "People are free to." were answered with
        # "Looks like you didn't finish" while the learner was taking a breath.
        self.assertEqual(ending_of("The aspect that.", UNSURE), Ending.HANGING)
        self.assertEqual(ending_of("People are free to.", UNSURE), Ending.HANGING)
        self.assertEqual(ending_of("I would like to talk about.", UNSURE), Ending.HANGING)

    def test_words_that_never_end_a_sentence_hang_whatever_the_voice_says(self):
        for text in (
            "Because I like the.",
            "I went there with my.",
            "I was tired and.",
            "أنا بدي أحكي عن.",
            "أنا رحت عشان.",
            "Ich bleibe zu Hause, weil.",
        ):
            self.assertEqual(ending_of(text, SURE), Ending.HANGING, text)

    def test_a_soft_ending_hangs_only_when_the_voice_sounds_unfinished_too(self):
        self.assertEqual(ending_of("My favorite food is.", UNSURE), Ending.HANGING)
        self.assertEqual(ending_of("My favorite food is.", SURE), Ending.OPEN)
        self.assertEqual(ending_of("People are free to.", SURE), Ending.OPEN)
        # Unknown voice counts as unsure.
        self.assertEqual(ending_of("People are free to.", None), Ending.HANGING)

    def test_whole_short_answers_are_not_cut_off(self):
        for text in (
            "Yes, I want to.",
            "I'd love to.",
            "I like that.",
            "I know that.",
            "I think so.",
            "Thank you.",
            "Yes, I can.",
            "وأنا كمان.",
            "الجو حلو اليوم يعني.",
            "ما في.",
            "بدي أجرب مرة ثانية.",
        ):
            self.assertEqual(ending_of(text, UNSURE), Ending.OPEN, text)

    def test_questions_exclamations_and_one_or_two_words_never_hang(self):
        for text in ("What are you talking about?", "Who did you go with?", "To.", "The.", "Free to."):
            self.assertEqual(ending_of(text, UNSURE), Ending.OPEN, text)

    def test_a_thinking_sound_at_the_end_is_still_thinking_even_alone(self):
        for text in ("Um.", "So, um.", "I think, uh", "أمم", "يعني أنا، أمم.", "استنى لحظة."):
            self.assertEqual(ending_of(text, SURE), Ending.THINKING, text)

    def test_a_line_that_trails_off_hangs_when_the_voice_is_unsure(self):
        self.assertEqual(ending_of("I think democracy is important,", UNSURE), Ending.HANGING)
        self.assertEqual(ending_of("I think democracy is important,", SURE), Ending.OPEN)
