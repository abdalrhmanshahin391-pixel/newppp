// «ترجم الصفحة»: the page the reader is on, translated whole into Arabic. The server reads the
// page's own text (a library book's from book_pages, with the reader's session; a private book's,
// or a library book read straight from its PDF, comes with the request, as for «ترجملي»), takes
// 10 Emith requests at once, then asks the same model as «ترجملي» for the page as blocks.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import {
  PAGE_TRANSLATION_COST,
  pageTextForTranslation,
  pageTranslationProblem,
  pageTranslationPrompt,
  readArabicBlocks,
  type ArabicBlock,
} from "@/lib/book-page-translation";

const Input = z.object({
  bookId: z.string().uuid(),
  page: z.number().int().min(1).max(5000),
  own: z.boolean().optional(),
  pageText: z.string().max(60000).optional(),
});

export type PageTranslationResult =
  { ok: true; blocks: ArabicBlock[] } | { ok: false; message: string };

const LATE = "تأخرت يوزيوا بالترجمة. جرّب مرة ثانية.";

export const bookTranslatePage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => Input.parse(data))
  .handler(async ({ data, context }): Promise<PageTranslationResult> => {
    const unavailable = { ok: false as const, message: "هاي الصفحة مش متاحة هلأ." };
    let pageText = "";
    if (data.own) {
      // Row level security returns the book only to its owner.
      const { data: mine } = await context.supabase
        .from("user_books")
        .select("page_count, status")
        .eq("id", data.bookId)
        .maybeSingle();
      if (!mine || mine.status !== "ready") return unavailable;
      if (mine.page_count && data.page > Number(mine.page_count)) return unavailable;
      pageText = data.pageText ?? "";
    } else {
      const [{ data: page, error }, { data: book }] = await Promise.all([
        context.supabase
          .from("book_pages")
          .select("text")
          .eq("book_id", data.bookId)
          .eq("page", data.page)
          .maybeSingle(),
        context.supabase.from("books").select("id").eq("id", data.bookId).maybeSingle(),
      ]);
      if (error || !book) return unavailable;
      pageText = page ? String(page.text ?? "") : (data.pageText ?? "");
    }
    const text = pageTextForTranslation(pageText);
    const problem = pageTranslationProblem(text);
    if (problem) return { ok: false, message: problem };

    const { resolveRitaV3Key } = await import("@/lib/rita-v3.server");
    const key = await resolveRitaV3Key("groq", "GROQ_API_KEY");
    if (!key) return { ok: false, message: "يوزيوا مش متاحة هلأ. جرّب كمان شوي." };
    const { takeGroqRequestFor } = await import("@/lib/groq-requests.server");
    const taken = await takeGroqRequestFor(context, PAGE_TRANSLATION_COST);
    if (!taken.ok) return { ok: false, message: taken.message };
    try {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          temperature: 0.2,
          max_completion_tokens: 6000,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: pageTranslationPrompt() },
            { role: "user", content: `PAGE TEXT:\n${text}` },
          ],
        }),
        signal: AbortSignal.timeout(45_000),
      });
      if (response.status === 429)
        return { ok: false, message: "يوزيوا مشغولة شوي. جرّب كمان لحظات." };
      if (!response.ok) return { ok: false, message: LATE };
      const json = await response.json();
      const blocks = readArabicBlocks(String(json?.choices?.[0]?.message?.content ?? ""));
      if (!blocks.length) return { ok: false, message: LATE };
      return { ok: true, blocks };
    } catch {
      return { ok: false, message: LATE };
    }
  });
