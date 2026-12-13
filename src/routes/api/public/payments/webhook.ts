import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { verifyWebhook, EventName, type PaddleEnv } from "@/lib/paddle.server";
import { getSupabasePublicConfig } from "@/integrations/supabase/config";

let _supabase: ReturnType<typeof createClient> | null = null;
function getSupabase() {
  if (!_supabase) {
    const { url } = getSupabasePublicConfig();
    const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    if (!url || !key) {
      throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY for payment webhook");
    }
    _supabase = createClient(url, key, { auth: { persistSession: false } });
  }
  return _supabase;
}

const GRANT_COLUMNS = [
  ["flashcards", "max_flashcards"],
  ["ai_questions", "max_ai_questions"],
  ["summaries", "max_summaries"],
  ["todo_tasks", "max_todo_tasks"],
  ["calendar_items", "max_calendar_items"],
  ["all_in_one_lectures", "max_all_in_one_lectures"],
  ["all_in_one_questions", "max_all_in_one_questions"],
  ["archive_questions", "max_archive_questions"],
  ["groups", "max_groups"],
] as const;

/** Finds the plan a purchased price belongs to, by its price id or slug. */
async function planForPrice(priceId?: string | null, planSlug?: string | null) {
  const db = getSupabase();
  if (!priceId) return null;
  const { data } = await (db as any)
    .from("plans")
    .select("*")
    .or(
      `paddle_price_monthly.eq.${priceId},paddle_price_yearly.eq.${priceId},paddle_price_once.eq.${priceId}`,
    )
    .maybeSingle();
  // The price is what was paid, so it decides the plan. A different slug in the checkout's
  // custom data (sent by the browser) is only logged: refusing would leave a paying learner on the
  // free plan while Paddle retries the event.
  if (data && planSlug && data.slug !== planSlug)
    console.warn(`Payment for ${data.slug} arrived with custom plan ${planSlug}; using the price.`);
  return data as Record<string, any> | null;
}

/** An Emith top-up bought with this price (emith_packs), or null. */
async function emithPackForPrice(priceId?: string | null) {
  if (!priceId) return null;
  const { data } = await (getSupabase() as any)
    .from("emith_packs")
    .select("slug")
    .eq("paddle_price_once", priceId)
    .maybeSingle();
  return (data ?? null) as { slug: string } | null;
}

/**
 * An Emith top-up paid for: its requests times the steps bought (the item's quantity), once per
 * payment (emith_pack_grant). The learner's plan stays as it is. One step is sent without a
 * quantity, so it works before 20261210150000_emith_top_up_any_amount.sql too.
 */
async function grantEmithPack(
  userId: string,
  slug: string,
  transactionId: string,
  env: PaddleEnv,
  quantity: number,
) {
  const steps = Number.isInteger(quantity) && quantity > 1 ? quantity : 1;
  const { error } = await (getSupabase() as any).rpc("emith_pack_grant", {
    p_user: userId,
    p_pack: slug,
    p_transaction: transactionId,
    p_environment: env,
    ...(steps > 1 ? { p_quantity: steps } : {}),
  });
  if (error) throw new Error(`Emith top-up not recorded: ${error.message}`);
}

async function putOnPlan(userId: string, slug: string) {
  const db = getSupabase();
  const { error } = await (db as any).rpc("activate_user_plan", {
    _user_id: userId,
    _plan_slug: slug,
  });
  if (error) {
    console.warn("RPC activate_user_plan error, trying direct upsert:", error);
    await (db as any)
      .from("user_plans")
      .upsert(
        { user_id: userId, plan_slug: slug, updated_at: new Date().toISOString() },
        { onConflict: "user_id" },
      );
  }
}

/** A one-time pack: add its allowances on top of whatever the student had. */
async function grantPack(
  userId: string,
  plan: Record<string, any>,
  transactionId: string,
  env: PaddleEnv,
) {
  const row: Record<string, unknown> = {
    user_id: userId,
    plan_slug: plan.slug,
    transaction_id: transactionId,
    environment: env,
  };
  for (const [grantCol, planCol] of GRANT_COLUMNS) {
    row[grantCol] = Number(plan[planCol] ?? 0);
  }
  // transaction_id is unique, so a replayed event cannot grant credits twice.
  await (getSupabase() as any)
    .from("plan_credit_grants")
    .upsert(row, { onConflict: "transaction_id", ignoreDuplicates: true });
  await putOnPlan(userId, plan.slug);
}

async function recordWebhookPaymentMethod(userId: string, data: any, env: PaddleEnv) {
  try {
    const payment = data?.payments?.[0] || data?.payment;
    const details = payment?.method_details;
    const card = details?.card;
    const customerId = data?.customerId || data?.customer_id;
    const paymentMethodId = payment?.payment_method_id || payment?.paymentMethodId;

    if (card && (details?.type === "card" || details?.type === "apple_pay" || card?.last4)) {
      const db = getSupabase();
      await (db as any).from("customer_payment_methods").insert({
        user_id: userId,
        paddle_customer_id: customerId || null,
        paddle_payment_method_id: paymentMethodId || null,
        card_brand: (card.type || "card").toLowerCase(),
        card_last4: card.last4 || "••••",
        card_exp_month: card.expiry_month || null,
        card_exp_year: card.expiry_year || null,
        cardholder_name: card.cardholder_name || null,
        environment: env,
      });
    }
  } catch (err) {
    console.warn("recordWebhookPaymentMethod error:", err);
  }
}

async function handleTransactionCompleted(data: any, env: PaddleEnv) {
  const userId = data?.customData?.userId;
  if (!userId) return;
  const item = data?.items?.[0];
  const priceId = item?.price?.id || item?.price?.importMeta?.externalId;
  const planSlug = data?.customData?.planSlug;

  // An Emith top-up adds requests and never changes the plan.
  const pack = await emithPackForPrice(priceId);
  if (pack) {
    await grantEmithPack(userId, pack.slug, data.id, env, Number(item?.quantity ?? 1));
    await recordWebhookPaymentMethod(userId, data, env);
    return;
  }

  const plan = await planForPrice(priceId, planSlug);
  const targetSlug = plan?.slug;
  if (!targetSlug) return;

  if (plan?.billing_kind === "lifetime") {
    await grantPack(userId, plan, data.id, env);
  } else {
    await putOnPlan(userId, targetSlug);
  }

  await recordWebhookPaymentMethod(userId, data, env);
}

async function handleSubscriptionCreated(data: any, env: PaddleEnv) {
  const userId = data?.customData?.userId;
  const item = data?.items?.[0];
  const priceId = item?.price?.id || item?.price?.importMeta?.externalId;
  const productId = item?.product?.id || item?.product?.importMeta?.externalId;
  const planSlug = data?.customData?.planSlug;
  if (!userId) return;

  const plan = await planForPrice(priceId, planSlug);
  const targetSlug = plan?.slug;

  await (getSupabase() as any).from("subscriptions").upsert(
    {
      user_id: userId,
      paddle_subscription_id: data.id,
      paddle_customer_id: data.customerId,
      product_id: productId ?? null,
      price_id: priceId ?? null,
      plan_slug: targetSlug ?? null,
      status: data.status,
      current_period_start: data.currentBillingPeriod?.startsAt,
      current_period_end: data.currentBillingPeriod?.endsAt,
      environment: env,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "paddle_subscription_id" },
  );

  if (targetSlug) await putOnPlan(userId, targetSlug);

  await recordWebhookPaymentMethod(userId, data, env);
}

/** The row we stored for a Paddle subscription (its learner and plan). */
async function storedSubscription(subscriptionId: string, env: PaddleEnv) {
  const { data } = await (getSupabase() as any)
    .from("subscriptions")
    .select("user_id, plan_slug")
    .eq("paddle_subscription_id", subscriptionId)
    .eq("environment", env)
    .maybeSingle();
  return (data ?? null) as { user_id: string; plan_slug: string | null } | null;
}

/** A subscription ended: the plan of another one still running, else the free plan. */
async function planAfterEnd(userId: string, env: PaddleEnv) {
  const { data } = await (getSupabase() as any)
    .from("subscriptions")
    .select("plan_slug")
    .eq("user_id", userId)
    .eq("environment", env)
    .in("status", ["active", "trialing"])
    .not("plan_slug", "is", null)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  await putOnPlan(userId, data?.plan_slug ?? "starter");
}

/**
 * Renewals, plan changes (a new price from Paddle's portal) and status changes. A new plan takes
 * effect at once: its minutes and requests follow the plan (see quota_plan_slug()).
 */
async function handleSubscriptionUpdated(data: any, env: PaddleEnv) {
  const item = data?.items?.[0];
  const priceId = item?.price?.id || item?.price?.importMeta?.externalId;
  const plan = priceId ? await planForPrice(priceId, null).catch(() => null) : null;
  const stored = await storedSubscription(data.id, env);
  const update: Record<string, unknown> = {
    status: data.status,
    current_period_start: data.currentBillingPeriod?.startsAt,
    current_period_end: data.currentBillingPeriod?.endsAt,
    cancel_at_period_end: data.scheduledChange?.action === "cancel",
    updated_at: new Date().toISOString(),
  };
  if (plan?.slug) {
    update.plan_slug = plan.slug;
    update.price_id = priceId;
  }
  await (getSupabase() as any)
    .from("subscriptions")
    .update(update)
    .eq("paddle_subscription_id", data.id)
    .eq("environment", env);

  const userId = data?.customData?.userId || stored?.user_id;
  if (!userId) return;
  if (data.status === "canceled") await planAfterEnd(userId, env);
  else if (
    plan?.slug &&
    plan.slug !== stored?.plan_slug &&
    (data.status === "active" || data.status === "trialing")
  )
    await putOnPlan(userId, plan.slug);
}

async function handleSubscriptionCanceled(data: any, env: PaddleEnv) {
  const stored = await storedSubscription(data.id, env);
  await (getSupabase() as any)
    .from("subscriptions")
    .update({ status: "canceled", updated_at: new Date().toISOString() })
    .eq("paddle_subscription_id", data.id)
    .eq("environment", env);

  const userId = data?.customData?.userId || stored?.user_id;
  if (userId) await planAfterEnd(userId, env);
}

async function handleWebhook(req: Request, env: PaddleEnv) {
  const event = await verifyWebhook(req, env);
  switch (event.eventType) {
    case EventName.TransactionCompleted:
      await handleTransactionCompleted(event.data, env);
      break;
    case EventName.SubscriptionCreated:
      await handleSubscriptionCreated(event.data, env);
      break;
    case EventName.SubscriptionUpdated:
      await handleSubscriptionUpdated(event.data, env);
      break;
    case EventName.SubscriptionCanceled:
      await handleSubscriptionCanceled(event.data, env);
      break;
    default:
      console.log("Unhandled payments event:", event.eventType);
  }
}

export const Route = createFileRoute("/api/public/payments/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const url = new URL(request.url);
        const env = (url.searchParams.get("env") || "sandbox") as PaddleEnv;
        try {
          await handleWebhook(request, env);
          return Response.json({ received: true });
        } catch (e) {
          console.error("Payments webhook error:", e);
          return new Response("Webhook error", { status: 400 });
        }
      },
    },
  },
});
