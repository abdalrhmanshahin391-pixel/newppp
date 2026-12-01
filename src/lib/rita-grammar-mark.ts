// The free conversation's mark under the learner's sentence (Dec 2026): Uzyra starts her reply with
// [[OK]] when the sentence they said in the language they learn is right, [[FIX]] when it has a
// real mistake, and nothing for Arabic or mixed lines. The voice worker keeps the mark out of her
// voice (rita_grammar_mark.py); the page reads it from the model's text and strips it from what
// it shows and saves. It comes with the reply, so it costs nothing more.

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
