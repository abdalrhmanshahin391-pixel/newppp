// The free conversation's sentence panel: one answer (the correction with the casual way on the
// first tap, or the slang / professional way when asked; for an Arabic line, the way to say it in
// the language being learned), one Emith request each. See src/lib/sentence-coach.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { LANGUAGE_CODE_PATTERN } from "@/lib/learning-language";
import {
  COACH_MARKS,
  COACH_MAX_CHARS,
  COACH_STYLES,
  coachPrompt,
  readCoachAnswer,
  type CoachAnswer,
} from "@/lib/sentence-coach";

const Input = z.object({
  sentence: z.string().trim().min(1).max(COACH_MAX_CHARS),
  style: z.enum(COACH_STYLES as [string, ...string[]]),
  first: z.boolean(),
  mark: z.enum(COACH_MARKS).nullable(),
  explanation: z.enum(["ar", "en"]),
  /** The language being learned ("en", "de"…); older pages do not send it. */
  learning: z.string().regex(LANGUAGE_CODE_PATTERN).nullable().optional(),
});

export type CoachResult = { ok: true; answer: CoachAnswer } | { ok: false; message: string };

const LATE = "ما زبطت هلأ. جرّب مرة ثانية.";

export const coachSentence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => Input.parse(data))
  .handler(async ({ data, context }): Promise<CoachResult> => {
    if ((data.sentence.match(/\p{L}/gu)?.length ?? 0) < 2)
      return { ok: false, message: "هاي الجملة قصيرة كتير." };
    const { resolveRitaV3Key } = await import("@/lib/rita-v3.server");
    const key = await resolveRitaV3Key("groq", "GROQ_API_KEY");
    if (!key) return { ok: false, message: "يوزيوا مش متاحة هلأ. جرّب كمان شوي." };
    const { takeGroqRequestFor } = await import("@/lib/groq-requests.server");
    const taken = await takeGroqRequestFor(context, 1);
    if (!taken.ok) return { ok: false, message: taken.message };
    try {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          temperature: 0.3,
          max_completion_tokens: 1500,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: coachPrompt(
                data.style as (typeof COACH_STYLES)[number],
                data.first,
                data.explanation,
                data.mark,
                data.learning ?? null,
              ),
            },
            { role: "user", content: `SENTENCE: ${data.sentence}` },
          ],
        }),
        signal: AbortSignal.timeout(20_000),
      });
      if (response.status === 429)
        return { ok: false, message: "يوزيوا مشغولة شوي. جرّب كمان لحظات." };
      if (!response.ok) return { ok: false, message: LATE };
      const json = await response.json();
      const answer = readCoachAnswer(
        String(json?.choices?.[0]?.message?.content ?? ""),
        data.learning ?? "en",
      );
      return answer ? { ok: true, answer } : { ok: false, message: LATE };
    } catch {
      return { ok: false, message: LATE };
    }
  });
