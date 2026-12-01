import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { z } from "zod";
import { getSupabasePublicConfig } from "@/integrations/supabase/config";
import { productCopyFields } from "@/lib/brand";

export type PlanRow = {
  slug: string;
  name: string;
  tagline: string;
  price_cents: number;
  yearly_cents: number;
  free_talk_seconds: number;
  free_talk_period: "monthly" | "lifetime" | "daily";
  /** How often a subscription renews: 1 (Uzyra) or 3 months (the older plans). */
  billing_months?: number;
  max_flashcards: number | null;
  max_ai_questions: number | null;
  max_summaries: number | null;
  max_todo_tasks: number | null;
  max_calendar_items: number | null;
  max_groups: number | null;
  max_all_in_one_lectures: number | null;
  max_all_in_one_questions: number | null;
  max_archive_questions: number | null;
  todo_full: boolean;
  rich_cards: boolean;
  feature_lecture_qgen: boolean;
  feature_archive_qgen: boolean;
  feature_all_in_one: boolean;
  sort: number;
  billing_kind?: "monthly" | "lifetime";
  once_cents?: number;
  paddle_price_monthly?: string | null;
  paddle_price_yearly?: string | null;
  paddle_price_once?: string | null;
};

export type PlanUsage = {
  plan: PlanRow;
  usage: {
    summaries: number;
    ai_questions: number;
    flashcards: number;
    todo_tasks: number;
    calendar_items: number;
    all_in_one_lectures: number;
    all_in_one_questions: number;
    archive_questions: number;
    groups: number;
  };
  /** Extra allowance bought as one-time packs, on top of the plan caps. */
  grants?: Partial<Record<keyof PlanUsage["usage"], number>>;
  /** Set while a claimed special offer is still running. */
  offer_name?: string | null;
  offer_expires_at?: string | null;
  is_admin: boolean;
};

const PLANS_CACHE_TTL_MS = 60_000;
let cachedPlans: { at: number; data: PlanRow[] } | null = null;
let inFlightPlans: Promise<PlanRow[]> | null = null;

async function fetchPlans(): Promise<PlanRow[]> {
  const { url, publishableKey } = getSupabasePublicConfig();
  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(url, publishableKey, { auth: { persistSession: false } });
  const { data, error } = await (client.from as any)("plans")
    .select("*")
    .eq("published", true)
    .order("sort");
  if (error) throw new Error(error.message);
  return ((data ?? []) as PlanRow[]).map((plan) => productCopyFields(plan, ["name", "tagline"]));
}

/** Public plan catalogue for the pricing page with in-memory edge caching for sub-millisecond SSR. */
export const listPlans = createServerFn({ method: "GET" }).handler(async () => {
  const now = Date.now();
  if (cachedPlans && now - cachedPlans.at < PLANS_CACHE_TTL_MS) {
    return cachedPlans.data;
  }
  if (!inFlightPlans) {
    inFlightPlans = fetchPlans()
      .then((data) => {
        cachedPlans = { at: Date.now(), data };
        return data;
      })
      .catch((err) => {
        if (cachedPlans) return cachedPlans.data;
        throw err;
      })
      .finally(() => {
        inFlightPlans = null;
      });
  }
  return inFlightPlans;
});

/** The signed-in student's plan plus what they have used this month. */
export const myPlanUsage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await ((context as any).supabase as any).rpc("my_plan_usage");
    if (error) throw new Error(error.message);
    if (!data?.plan) return data as PlanUsage;
    const usage = data as PlanUsage;
    return {
      ...productCopyFields(usage, ["offer_name"]),
      plan: productCopyFields(usage.plan, ["name", "tagline"]),
    };
  });

/** Counts locally created flashcards against the plan limit. */
export const recordFlashcards = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ count: z.number().int().min(1).max(50) }).parse(d))
  .handler(async ({ data, context }) => {
    const userId = (context as any).userId as string;
    const { assertQuota, bumpQuota } = await import("@/lib/quota.server");
    await assertQuota(userId, "flashcards", data.count);
    await bumpQuota(userId, "flashcards", data.count);
    return { ok: true };
  });

/** Confirms a plan assigned by a verified webhook; checkout browser state grants no access. */
export const activatePlanAfterCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        planSlug: z.string().min(1),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const userId = (context as any).userId as string;
    const client = (context as any).supabase as any;
    // Browser checkout completion is not payment evidence; only confirm an existing assignment.
    const {data: assigned,error} = await client.from("user_plans").select("plan_slug").eq("user_id",userId).maybeSingle();
    if(error || assigned?.plan_slug !== data.planSlug) throw new Error("Payment confirmation is pending. Your plan will appear after verification.");
    return {ok:true,planSlug:assigned.plan_slug};
  });
