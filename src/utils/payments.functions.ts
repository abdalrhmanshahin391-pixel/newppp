// The checkout's server side: which Paddle price a purchase uses (read from our own tables, never
// from the browser), and plan changes for learners who already pay for a subscription.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/legacy-auth-middleware";
import type { PaddleEnv } from "@/lib/paddle.server";
import { planPriceId } from "@/lib/paddle-checkout";

const envSchema = z.enum(["sandbox", "live"]);

type PaddlePrice = { id: string; amountCents?: number; currency?: string; status?: string };

async function paddleFetch(env: PaddleEnv, path: string, init?: RequestInit) {
  const { gatewayFetch } = await import("@/lib/paddle.server");
  return gatewayFetch(env, path, init);
}

/** One price from the Paddle catalog of `env`, or null when it is not there. Never throws. */
async function lookupPrice(env: PaddleEnv, priceId: string): Promise<PaddlePrice | null> {
  try {
    const isPri = priceId.startsWith("pri_");
    const path = isPri
      ? `/prices/${encodeURIComponent(priceId)}`
      : `/prices?external_id=${encodeURIComponent(priceId)}`;
    const response = await paddleFetch(env, path, { signal: AbortSignal.timeout(15_000) });
    const text = await response.text();
    if (!response.ok) {
      console.error(`Payments lookup failed (${response.status}) in ${env}: ${text.slice(0, 200)}`);
      return null;
    }
    const body = JSON.parse(text) as { data?: any };
    const price = isPri ? body.data : body.data?.[0];
    if (!price?.id) return null;
    const amount = price.unit_price?.amount;
    return {
      id: price.id,
      amountCents: amount ? Number(amount) : undefined,
      currency: price.unit_price?.currency_code,
      status: price.status,
    };
  } catch (error) {
    console.error(`Payments lookup crashed in ${env}:`, error);
    return null;
  }
}

const NOT_ON_SALE =
  "This plan is not on sale yet. Please try again in a few minutes or contact support.";

export type CheckoutPrice =
  | {
      ok: true;
      paddlePriceId: string;
      environment: PaddleEnv;
      amountCents?: number;
      currency?: string;
      /**
       * The plan of a subscription that is already running ("" when its plan is unknown), or null.
       * A plan bought then changes that subscription instead of starting a second one.
       */
      currentPlan: string | null;
    }
  | { ok: false; error: string };

type Running = { paddle_subscription_id: string; plan_slug: string | null; status: string };

/** The learner's running subscription in `env` (active, trialing or past due), if any. */
async function runningSubscription(
  client: any,
  userId: string,
  env: PaddleEnv,
): Promise<Running | null> {
  const { data } = await client
    .from("subscriptions")
    .select("paddle_subscription_id, plan_slug, status")
    .eq("user_id", userId)
    .eq("environment", env)
    .in("status", ["active", "trialing", "past_due"])
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data ?? null) as Running | null;
}

/** The stored Paddle price of a plan or top-up, checked against Paddle's catalog. */
async function priceFor(
  item: { kind: "plan" | "pack"; slug: string },
  billing: string | undefined,
  env: PaddleEnv,
): Promise<{ ok: true; price: PaddlePrice } | { ok: false; error: string }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/legacy-client.server");
  let stored: string | null = null;
  if (item.kind === "plan") {
    const { data } = await (supabaseAdmin as any)
      .from("plans")
      .select(
        "slug, published, billing_kind, paddle_price_monthly, paddle_price_yearly, paddle_price_once",
      )
      .eq("slug", item.slug)
      .maybeSingle();
    if (!data || data.published === false) return { ok: false, error: "That plan is not on sale." };
    stored = planPriceId(data, billing);
  } else {
    const { data } = await (supabaseAdmin as any)
      .from("emith_packs")
      .select("slug, active, paddle_price_once")
      .eq("slug", item.slug)
      .maybeSingle();
    if (!data || data.active === false) return { ok: false, error: "That top-up is not on sale." };
    stored = data.paddle_price_once ?? null;
  }
  if (!stored) return { ok: false, error: NOT_ON_SALE };
  // Only the environment the page runs in: a test page never opens a live charge, or the reverse.
  const price = await lookupPrice(env, stored);
  if (!price || (price.status && price.status !== "active")) return { ok: false, error: NOT_ON_SALE };
  return { ok: true, price };
}

/**
 * The Paddle price the checkout opens for a plan or an Emith top-up, in the page's environment.
 * Never throws: the checkout shows a calm message instead of breaking.
 */
export const checkoutPrice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(["plan", "pack"]),
        slug: z.string().regex(/^[a-z0-9_]{2,40}$/),
        billing: z.string().max(20).optional(),
        environment: envSchema,
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<CheckoutPrice> => {
    try {
      const found = await priceFor(data, data.billing, data.environment);
      if (!found.ok) return found;
      const current =
        data.kind === "plan"
          ? await runningSubscription(context.supabase, context.userId, data.environment)
          : null;
      return {
        ok: true,
        paddlePriceId: found.price.id,
        environment: data.environment,
        amountCents: found.price.amountCents,
        currency: found.price.currency,
        currentPlan: current ? (current.plan_slug ?? "") : null,
      };
    } catch (error) {
      console.error("checkoutPrice failed:", error);
      return { ok: false, error: NOT_ON_SALE };
    }
  });

export type PlanSwitch =
  | { ok: true; done: boolean; dueTodayCents: number; currency: string; samePlan?: boolean }
  | { ok: false; error: string };

/**
 * Moves a paying learner's running subscription to another plan instead of starting a second one.
 * With `preview` it only asks Paddle what is due today; otherwise Paddle charges the difference on
 * the card it already has (prorated now), and nothing changes if that payment fails. The plan
 * itself changes when Paddle's subscription.updated webhook arrives.
 */
export const switchMyPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        planSlug: z.string().regex(/^[a-z0-9_]{2,40}$/),
        environment: envSchema,
        preview: z.boolean().default(true),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<PlanSwitch> => {
    const sub = await runningSubscription(context.supabase, context.userId, data.environment);
    if (!sub) return { ok: false, error: "You have no running subscription to change." };
    if (sub.plan_slug === data.planSlug)
      return { ok: true, done: false, dueTodayCents: 0, currency: "USD", samePlan: true };
    const found = await priceFor({ kind: "plan", slug: data.planSlug }, undefined, data.environment);
    if (!found.ok) return found;

    const path = `/subscriptions/${encodeURIComponent(sub.paddle_subscription_id)}${
      data.preview ? "/preview" : ""
    }`;
    const response = await paddleFetch(data.environment, path, {
      method: "PATCH",
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        items: [{ price_id: found.price.id, quantity: 1 }],
        proration_billing_mode: "prorated_immediately",
        on_payment_failure: "prevent_change",
        // Renewals carry this, so the webhook keeps matching the subscription to its new plan.
        custom_data: { userId: context.userId, planSlug: data.planSlug },
      }),
    }).catch(() => null);
    const text = response ? await response.text() : "";
    if (!response?.ok) {
      console.error(`Plan switch failed (${response?.status}): ${text.slice(0, 300)}`);
      return {
        ok: false,
        error: data.preview
          ? "We could not work out the price of this change. Please try again."
          : "Your card was not charged and your plan did not change. Please try again, or update your card in Settings.",
      };
    }
    let body: any = null;
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
    const totals = body?.data?.immediate_transaction?.details?.totals;
    const due = Number(totals?.grand_total ?? totals?.total ?? 0);
    return {
      ok: true,
      done: !data.preview,
      dueTodayCents: Number.isFinite(due) ? due : 0,
      currency: String(body?.data?.currency_code ?? totals?.currency_code ?? "USD"),
    };
  });
