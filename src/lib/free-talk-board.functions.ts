// The free conversation's study circle (Emith): flashcards and four-option questions from what the
// learner selected on the grammar board or in the chat, one Emith request each, as in the lessons.
// Both are the learner's own conversation (Uzyra wrote the board in their call), so the selection
// and the lines around it come from the page, capped in length (a whole table of the board fits,
// laid out in rows: free-talk-emith.ts); the checks on what comes back are the lessons'
// (study-practice.ts). Nothing is stored.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { MAX_PRACTICE_QUOTE } from "@/lib/free-talk-emith";
import { MAX_CONTEXT_CHARS } from "@/lib/study/study-resolve";
import {
  askPracticeModel,
  cleanMcqs,
  makeCards,
  mcqCount,
  mcqSystemPrompt,
  NO_CARDS_TEXT,
  NO_MCQ_TEXT,
  PRACTICE_FAILURE_TEXT,
  practiceUserMessage,
  type StudyCard,
  type StudyMcq,
} from "@/lib/study/study-practice";

const BoardInput = z.object({
  /** What was selected on the board or in the chat (a table's rows one per line). */
  quote: z.string().trim().min(1).max(MAX_PRACTICE_QUOTE),
  /** The lines around it (the board's title, section and row; the chat's line and the one before). */
  context: z.string().max(MAX_CONTEXT_CHARS).default(""),
  /** Flashcards only: the selection's important words, or its whole sentences. */
  style: z.enum(["terms", "sentences"]).optional(),
});

type Failure = { ok: false; code: string; message: string };
export type BoardCardsResult = { ok: true; cards: StudyCard[] } | Failure;
export type BoardMcqResult = { ok: true; questions: StudyMcq[] } | Failure;

function parse(data: unknown) {
  const result = BoardInput.safeParse(data);
  if (!result.success) throw new Error("Bad request.");
  return result.data;
}

/** The model's key, looked up before anything is counted (no key: nothing is taken). */
async function practiceKey(): Promise<string | null> {
  const { resolveRitaV3Key } = await import("@/lib/rita-v3.server");
  const key = await resolveRitaV3Key("groq", "GROQ_API_KEY");
  return key || null;
}

const NO_KEY: Failure = { ok: false, code: "no_key", message: PRACTICE_FAILURE_TEXT.no_key };

/** Takes one Emith request; the refusal to send back when none is left. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function takeRequest(context: { supabase: any; userId?: string }): Promise<Failure | null> {
  const { takeGroqRequestFor } = await import("@/lib/groq-requests.server");
  const taken = await takeGroqRequestFor(context);
  if (taken.ok) return null;
  return taken.reason === "used"
    ? { ok: false, code: "groq_requests_used", message: taken.message }
    : { ok: false, code: "failed", message: taken.message };
}

function ask(key: string, system: string, user: string, maxTokens: number, budgetMs?: number) {
  // Wrapped: the platform's fetch must be called on its own, not as a method of another object.
  return askPracticeModel({
    fetch: (input, init) => fetch(input, init),
    key,
    system,
    user,
    maxTokens,
    ...(budgetMs ? { budgetMs } : {}),
  });
}

/** Flashcards (a word or sentence from the board and its meaning). */
export const boardMakeCards = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(parse)
  .handler(async ({ data, context }): Promise<BoardCardsResult> => {
    const key = await practiceKey();
    if (!key) return NO_KEY;
    const refused = await takeRequest(context);
    if (refused) return refused;
    const made = await makeCards({
      ask: (system, user, budgetMs) =>
        ask(
          key,
          system +
            // Dec 2026: "for Arabic selections copy the Arabic phrase" made a board's table of
            // Arabic | English give Arabic fronts with Arabic meanings. The front is always the
            // language being learned (cleanCards also drops an Arabic front).
            "\nFor this grammar board a rule itself can be a card, even without examples. Copy the selected rule or key term on the front and explain its use on the back. When the board pairs Arabic with the language being learned (a table with an Arabic column), the front is always the side in the language being learned and the back its Arabic meaning: never an Arabic phrase on the front.",
          user,
          3500,
          budgetMs,
        ),
      quote: data.quote,
      context: data.context,
      // Word cards come from the selection only; a sentence card may also be an example sentence
      // of a selected rule, from the lines around it.
      checkText: data.style === "terms" ? data.quote : `${data.quote}\n${data.context}`,
      style: data.style,
    });
    if (!made.ok)
      return { ok: false, code: made.reason, message: PRACTICE_FAILURE_TEXT[made.reason] };
    if (!made.cards.length) return { ok: false, code: "no_cards", message: NO_CARDS_TEXT };
    return { ok: true, cards: made.cards };
  });

/** Questions with four options and one right answer, about the selection. */
export const boardMakeMcq = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(parse)
  .handler(async ({ data, context }): Promise<BoardMcqResult> => {
    const key = await practiceKey();
    if (!key) return NO_KEY;
    const refused = await takeRequest(context);
    if (refused) return refused;
    const count = mcqCount(data.quote);
    const asked = await ask(
      key,
      mcqSystemPrompt(count),
      practiceUserMessage(data.quote, data.context),
      4000,
    );
    if (!asked.ok)
      return { ok: false, code: asked.reason, message: PRACTICE_FAILURE_TEXT[asked.reason] };
    const questions = cleanMcqs(asked.reply, count);
    if (!questions.length) return { ok: false, code: "no_questions", message: NO_MCQ_TEXT };
    return { ok: true, questions };
  });
