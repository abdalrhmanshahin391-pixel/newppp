// The admin's side of a «كلمات» (words) stop: the books to draft from, drafting words from book
// pages with the AI, and saving a stop's words. Runs with the admin's own session; row-level
// security lets only admins write rita_path_words. Learners read the words straight from the table.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { buildWindowText } from "./rita-curriculum";
import {
  MAX_STOP_SENTENCES,
  MAX_STOP_WORDS,
  MIN_STOP_WORDS,
  WORD_EXERCISES,
  cleanStopSentences,
  cleanStopWords,
  type StopSentence,
  type StopWord,
} from "./path-words";

const uuid = z.string().uuid();
const MAX_PAGES = 10;
const MISSING = "محطات الكلمات بحاجة لتحديث قاعدة البيانات: طبّق ملف SQL «محطة الكلمات» أولاً.";
const SENTENCES_MISSING =
  "الجمل والتمارين الجديدة بحاجة لتحديث قاعدة البيانات: طبّق ملف SQL «جمل محطة الكلمات» أولاً.";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ctx = { supabase: any; userId: string };

function parse<S extends z.ZodTypeAny>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) throw new Error("Bad request.");
  return result.data;
}

async function assertAdmin(ctx: Ctx) {
  const { data, error } = await ctx.supabase.rpc("has_role", {
    _user_id: ctx.userId,
    _role: "admin",
  });
  if (error || !data) throw new Error("Forbidden: admin only");
}

function fail(error: { message?: string; code?: string } | null, label: string) {
  if (!error) return;
  if (/sentences|path_words_exercises/i.test(error.message ?? ""))
    throw new Error(SENTENCES_MISSING);
  if (
    /could not find|does not exist|schema cache|PGRST20[0-9]|42P01|42703|word_count/i.test(
      `${error.code ?? ""} ${error.message ?? ""}`,
    )
  )
    throw new Error(MISSING);
  throw new Error(`${label}: ${error.message ?? "database error"}`);
}

export type WordBook = { id: string; title: string; level: string; page_count: number };

/** The books of one language that have pages to draft words from. */
export const adminWordBooks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    parse(z.object({ language: z.string().regex(/^[a-z]{2,3}$/) }), data),
  )
  .handler(async ({ data, context }): Promise<WordBook[]> => {
    await assertAdmin(context);
    const { data: rows, error } = await context.supabase
      .from("rita_curricula")
      .select("id, title, title_ar, level, page_count, created_at")
      .eq("target_language", data.language)
      .neq("status", "archived")
      .order("created_at");
    if (error) throw new Error(`books: ${error.message}`);
    return (
      (rows ?? []) as {
        id: string;
        title: string;
        title_ar: string | null;
        level: string;
        page_count: number;
      }[]
    )
      .filter((row) => Number(row.page_count) > 0)
      .map((row) => ({
        id: row.id,
        title: row.title_ar || row.title,
        level: row.level,
        page_count: Number(row.page_count),
      }));
  });

/** Words and sentences drafted by the AI from some pages of a book, for the admin to check. */
export const adminDraftStopWords = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    parse(
      z
        .object({
          curriculumId: uuid,
          from: z.number().int().min(1).max(5_000),
          to: z.number().int().min(1).max(5_000),
          count: z.number().int().min(0).max(MAX_STOP_WORDS),
          sentenceCount: z.number().int().min(0).max(MAX_STOP_SENTENCES).default(0),
          avoid: z.array(z.string().max(60)).max(MAX_STOP_WORDS).default([]),
          avoidSentences: z.array(z.string().max(200)).max(MAX_STOP_SENTENCES).default([]),
        })
        .refine(
          (value) =>
            value.to >= value.from &&
            value.to - value.from < MAX_PAGES &&
            value.count + value.sentenceCount > 0,
        ),
      data,
    ),
  )
  .handler(async ({ data, context }): Promise<{ words: StopWord[]; sentences: StopSentence[] }> => {
    await assertAdmin(context);
    const db = context.supabase;
    const { data: book, error: bookError } = await db
      .from("rita_curricula")
      .select("id, target_language")
      .eq("id", data.curriculumId)
      .maybeSingle();
    if (bookError) throw new Error(`book: ${bookError.message}`);
    if (!book) throw new Error("ما لقينا الكتاب.");
    const { data: pages, error } = await db
      .from("rita_curriculum_pages")
      .select("page_no, text")
      .eq("curriculum_id", data.curriculumId)
      .gte("page_no", data.from)
      .lte("page_no", data.to);
    if (error) throw new Error(`pages: ${error.message}`);
    const rows = (pages ?? []) as { page_no: number; text: string }[];
    if (!rows.some((row) => row.text.trim().length > 20))
      throw new Error("هاي الصفحات لسا ما إلها نص. اقرأ صفحات الكتاب أولاً من صفحة الكتب.");
    const language = String(book.target_language ?? "en");
    const { draftStopWords } = await import("./rita-curriculum-ai.server");
    const drafted = await draftStopWords({
      language,
      pagesText: buildWindowText(rows, data.from, data.to),
      count: data.count,
      sentenceCount: data.sentenceCount,
      avoid: data.avoid,
      avoidSentences: data.avoidSentences,
    });
    return {
      words: cleanStopWords(drafted.words, language).slice(0, data.count),
      sentences: cleanStopSentences(drafted.sentences).slice(0, data.sentenceCount),
    };
  });

const WordInput = z.object({
  id: z.string().max(40).optional(),
  word: z.string().max(60),
  article: z.string().max(3).nullable().optional(),
  plural: z.string().max(60).optional(),
  meaning: z.string().max(80),
  example: z.string().max(200).optional(),
  example_ar: z.string().max(240).optional(),
  emoji: z.string().max(16).optional(),
  audio: z.string().max(120).optional(),
  audio_slow: z.string().max(120).optional(),
  example_audio: z.string().max(120).optional(),
  example_audio_slow: z.string().max(120).optional(),
});

const SentenceInput = z.object({
  id: z.string().max(40).optional(),
  text: z.string().max(200),
  meaning: z.string().max(240),
  focus: z.string().max(60).optional(),
  audio: z.string().max(120).optional(),
  audio_slow: z.string().max(120).optional(),
});

/** Saves a stop's words and exercises; learners see them at once. */
export const adminSaveStopWords = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    parse(
      z.object({
        itemId: uuid,
        words: z.array(WordInput).max(MAX_STOP_WORDS),
        sentences: z.array(SentenceInput).max(MAX_STOP_SENTENCES).default([]),
        exercises: z
          .array(
            z.enum([
              "meaning",
              "listen",
              "reverse",
              "match",
              "letters",
              "blank",
              "speak",
              "sentence_meaning",
              "sentence_order",
            ]),
          )
          .max(9),
      }),
      data,
    ),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{ version: string; words: StopWord[]; sentences: StopSentence[] }> => {
      await assertAdmin(context);
      const db = context.supabase;
      const { data: item, error: itemError } = await db
        .from("rita_path_items")
        .select("id, kind, language")
        .eq("id", data.itemId)
        .maybeSingle();
      fail(itemError, "stop");
      if (!item || item.kind !== "exercises") throw new Error("ما لقينا المحطة.");
      const words = cleanStopWords(data.words, String(item.language ?? "en"));
      if (words.length < MIN_STOP_WORDS)
        throw new Error(`المحطة بدها ${MIN_STOP_WORDS} كلمات على الأقل (كلمة ومعناها).`);
      // Every exercise ticked is stored as «all», so new kinds join the stop later too.
      const exercises = data.exercises.length === WORD_EXERCISES.length ? [] : data.exercises;
      const sentences = cleanStopSentences(data.sentences);
      const version = crypto.randomUUID();
      // Before the sentences migration the column is missing: a stop without sentences still saves.
      const row = {
        item_id: data.itemId,
        words,
        sentences,
        exercises,
        version,
        updated_by: context.userId,
      };
      let { error } = await db.from("rita_path_words").upsert(row, { onConflict: "item_id" });
      if (error && !sentences.length && /sentences/i.test(error.message ?? "")) {
        const rest: Record<string, unknown> = { ...row };
        delete rest.sentences;
        ({ error } = await db.from("rita_path_words").upsert(rest, { onConflict: "item_id" }));
      }
      fail(error, "save words");
      const { error: countError } = await db
        .from("rita_path_items")
        .update({ word_count: words.length, exercise_mode: "words" })
        .eq("id", data.itemId);
      fail(countError, "stop count");
      return { version, words, sentences };
    },
  );
