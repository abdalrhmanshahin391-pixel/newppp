// Pure parts of the Paddle checkout, tested with node (paddle-checkout.test.ts): which stored price
// a purchase uses, and the order totals read from Paddle.js checkout events.

export type PayEnv = "sandbox" | "live";

/** What the checkout page sells: a plan subscription or an Emith top-up. */
export type CheckoutItem = { kind: "plan"; slug: string } | { kind: "pack"; slug: string };

type PlanPrices = {
  billing_kind?: string | null;
  paddle_price_monthly?: string | null;
  paddle_price_yearly?: string | null;
  paddle_price_once?: string | null;
};

/**
 * The stored Paddle price for a plan: the one-time price for a lifetime pack, otherwise the yearly
 * one when the yearly period is asked for and exists, otherwise the plan's own period (monthly for
 * Uzywa). Null when the plan has no price in Paddle yet.
 */
export function planPriceId(plan: PlanPrices, billing?: string | null): string | null {
  const clean = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);
  if (plan.billing_kind === "lifetime") return clean(plan.paddle_price_once);
  if (billing === "yearly" && clean(plan.paddle_price_yearly)) return clean(plan.paddle_price_yearly);
  return clean(plan.paddle_price_monthly);
}

export type CheckoutTotals = {
  currency: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  /** The discount code Paddle accepted, if any. */
  discountCode: string | null;
};

const num = (v: unknown) => {
  const n = typeof v === "string" ? Number(v) : (v as number);
  return Number.isFinite(n) ? n : 0;
};

/**
 * The totals in a Paddle.js checkout event (checkout.loaded / checkout.updated /
 * checkout.discount.*). Paddle.js gives decimal amounts (23.0, not 2300). Null when the event has
 * no totals.
 */
export function totalsFromEvent(data: unknown): CheckoutTotals | null {
  const d = data as Record<string, any> | null | undefined;
  const t = d?.totals;
  if (!t || typeof t !== "object") return null;
  const code = d?.discount?.code;
  return {
    currency: String(d?.currency_code ?? "USD").toUpperCase(),
    subtotal: num(t.subtotal),
    discount: num(t.discount),
    tax: num(t.tax),
    total: num(t.total),
    discountCode: typeof code === "string" && code ? code : null,
  };
}

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JOD: "JD " };

/** "$23.00" from a decimal amount. */
export function money(amount: number, currency = "USD"): string {
  const sym = SYMBOL[currency] ?? `${currency} `;
  return `${amount < 0 ? "−" : ""}${sym}${Math.abs(amount).toFixed(2)}`;
}
