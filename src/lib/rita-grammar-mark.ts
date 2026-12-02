// The free conversation's mark under the learner's sentence (Dec 2026): Uzyra starts her reply with
// [[OK]] when the sentence they said in the language they learn is right, [[FIX]] when it has a
// real mistake or stops unfinished, and nothing for Arabic or mixed lines. The voice worker keeps
// the mark out of her voice (rita_grammar_mark.py); the page reads it from the model's text and
// strips it from what it shows and saves. It comes with the reply, so it costs nothing more.
//
// Every line shows a mark: a green check when right, and «?» otherwise. «?» covers a mistake
// ("fix"), an Arabic or mixed line ("say": the panel shows it in the language being learned) and a
// line Uzyra did not mark ("check": the panel judges it, and its answer becomes the saved mark).

export type GrammarMark = "ok" | "fix";

// A leading mark, with any space or line around it.
const LEADING_MARK = /^\s*\[\[\s*(ok|fix)\s*\]\]\s*/i;

/** The mark at the start of a reply (or null), and the reply without it. */
export function readGrammarMark(text: string): { mark: GrammarMark | null; text: string } {
  const found = LEADING_MARK.exec(text);
  if (!found) return { mark: null, text };
  return { mark: found[1]!.toLowerCase() as GrammarMark, text: text.slice(found[0].length) };
}

/** A saved value as a mark (anything else is no mark). */
export function asGrammarMark(value: unknown): GrammarMark | null {
  return value === "ok" || value === "fix" ? value : null;
}

/** What the badge under a line means. Only "ok" and "fix" are saved; the others come from the line. */
export type ShownMark = GrammarMark | "say" | "check";

// Arabic script, including the presentation forms a keyboard or recogniser can produce.
const ARABIC_LETTER = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/** The line has Arabic in it (all Arabic, or Arabic mixed with the language being learned). */
export function hasArabic(text: string): boolean {
  return ARABIC_LETTER.test(text);
}

/**
 * The badge a learner's line shows. `learning` is the language being learned ("en", "de"…);
 * `waiting`: Uzyra has not started the reply that carries this line's mark yet.
 */
export function shownMark(
  grammar: GrammarMark | null | undefined,
  text: string,
  learning: string | null,
  waiting: boolean,
): ShownMark | null {
  if (grammar) return grammar;
  if (waiting || !text.trim()) return null;
  return learning !== "ar" && hasArabic(text) ? "say" : "check";
}

/** The panel's judgement of an unmarked line, from its first answer. */
export function verdictOf(corrected: string | null): GrammarMark {
  return corrected ? "fix" : "ok";
}
