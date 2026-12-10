import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import { isPaidPlan, maxSteps, type EmithPack, type EmithTopUpAccess } from "@/lib/emith-packs";

// Emith top-ups on the server: what is sold (read with the server's key, the table is server only)
// and whether the signed-in learner may buy one (a paid plan, or an admin).

const PACKS_CACHE_TTL_MS = 60_000;
let cachedPacks: { at: number; data: EmithPack[] } | null = null;

async function readPacks(): Promise<EmithPack[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
  // `*`, not a column list: max_quantity exists only after 20261210150000, and the packs must still
  // show before that is applied (20 steps then).
  const { data, error } = await (supabaseAdmin.from as any)("emith_packs")
    .select("*")
    .eq("active", true)
    .order("sort");
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, any>[]).map((p) => ({
    slug: String(p.slug),
    name: String(p.name),
    requests: Number(p.requests),
    price_cents: Number(p.price_cents),
    currency: String(p.currency ?? "USD"),
    max_quantity: maxSteps({ max_quantity: p.max_quantity }),
  }));
}

/** The top-ups on sale; empty when none can be read (the pricing page then shows none). */
export const listEmithPacks = createServerFn({ method: "GET" }).handler(
  async (): Promise<EmithPack[]> => {
    const now = Date.now();
    if (cachedPacks && now - cachedPacks.at < PACKS_CACHE_TTL_MS) return cachedPacks.data;
    try {
      const data = await readPacks();
      cachedPacks = { at: now, data };
      return data;
    } catch (error) {
      console.error("Emith top-ups unavailable", String((error as Error)?.message).slice(0, 200));
      return cachedPacks?.data ?? [];
    }
  },
);

/** May the signed-in learner buy a top-up, and how many bought requests they have left. */
export const myEmithTopUp = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<EmithTopUpAccess> => {
    const supabase = (context as any).supabase as any;
    const { data: status } = await supabase.rpc("groq_request_status");
    const bought = Math.max(0, Number(status?.bought ?? 0) || 0);
    if (status?.unlimited) return { canBuy: true, bought };
    // The plan the learner has really paid for (quota_plan_slug: a free plan when it is not paid).
    const slug = typeof status?.plan === "string" ? status.plan : "";
    if (!slug) return { canBuy: false, bought };
    const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
    const { data: plan } = await (supabaseAdmin.from as any)("plans")
      .select("price_cents,yearly_cents,once_cents")
      .eq("slug", slug)
      .maybeSingle();
    return { canBuy: isPaidPlan(plan), bought };
  });
