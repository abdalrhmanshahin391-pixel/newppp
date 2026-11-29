import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import type { GroqRequestStatus } from "@/lib/groq-requests";

/**
 * The learner's voice time for the page. Read first with the learner's own sign-in
 * (free_talk_budget_mine, as the Emith number is), so it does not depend on the server's service
 * key; a known refusal (email not confirmed, plan not confirmed) is passed on as it is. Only when
 * that function cannot be reached (not yet in the database) is the server's own reading used.
 */
export const myFreeTalkBudget = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (context.supabase as any).rpc("free_talk_budget_mine");
    if (!error && data) return data as import("./free-talk.server").FreeTalkBudget;
    const message = String(error?.message ?? "");
    if (/^free_talk_[a-z_]+$/.test(message) && message !== "free_talk_signed_out")
      throw new Error(message);
    const { freeTalkBudgetForPage } = await import("./free-talk.server");
    return freeTalkBudgetForPage(context.userId, context.supabase);
  });

/** This month's Emith requests for the signed-in learner, read without taking one. */
export const myGroqRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<GroqRequestStatus> => {
    const { data, error } = await (context.supabase as any).rpc("groq_request_status");
    if (!error && data) return data as GroqRequestStatus;
    const { isVoiceAdmin, isAdminByOwnClient } = await import("./free-talk.server");
    if (
      (await isVoiceAdmin(context.userId)) ||
      (await isAdminByOwnClient(context.supabase, context.userId))
    )
      return {
        unlimited: true,
        plan: "admin",
        used: null,
        limit: null,
        left: null,
        period: "",
        resetsAt: null,
      };
    console.error(
      "Emith request status unavailable",
      String(error?.message ?? error).slice(0, 200),
    );
    throw new Error("groq_requests_unavailable");
  });
