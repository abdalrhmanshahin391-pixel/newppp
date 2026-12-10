// All in one — one lecture in, study guide + summary + flashcards + questions out.
// Reuses the Lecture Lab tables so the questions run in the existing runner.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { z } from "zod";

import type { ChatTarget } from "@/lib/mode-ai.server";

/** Where this mode sends its request: the owner's own key, or shared Uzywa AI. */
async function target(supabase: any): Promise<ChatTarget> {
  const { resolveChatTarget } = await import("@/lib/mode-ai.server");
  return await resolveChatTarget(supabase, "aio");
}

/** Read scanned lecture pages as images when the PDF has no text layer. */
export const aioReadPages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        images: z.array(z.object({ base64: z.string().min(100) })).min(1).max(12),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const userId = (context as any).userId as string;
    const { assertFeature, assertQuota } = await import("@/lib/quota.server");
    await assertFeature(userId, "feature_all_in_one");
    await assertQuota(userId, "all_in_one_lectures", 1);
    const t = await target((context as any).supabase);

    const res = await fetch(t.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${t.key}` },
      body: JSON.stringify({
        model: t.model,
        messages: [
          {
            role: "system",
            content:
              "You transcribe lecture slides. Write out every word you can read, slide by slide, as plain text. " +
              "No commentary, no markdown, no invented content.",
          },
          {
            role: "user",
            content: [
              { type: "text", text: "Transcribe these lecture pages in order." },
              ...data.images.map((i) => ({
                type: "image_url",
                image_url: { url: `data:image/jpeg;base64,${i.base64}` },
              })),
            ],
          },
        ],
      }),
    });
    if (res.status === 429) throw new Error("The AI is busy right now. Wait a few seconds and try again.");
    if (res.status === 402) throw new Error("This workspace is out of AI credits. Ask the site owner to top up.");
    if (!res.ok) throw new Error(`The AI could not read those pages (error ${res.status}).`);
    const json: any = await res.json();
    const text = String(json?.choices?.[0]?.message?.content ?? "").trim();
    if (text.length < 100) throw new Error("Those pages were too blurry to read. Paste the lecture text instead.");
    return { text: text.slice(0, 200_000) };
  });
