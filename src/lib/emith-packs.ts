// Emith top-ups (20261204100000_emith_topups_board_requests.sql): Emith requests bought on top of a
// plan's monthly ones. They never expire and are used after the month's own. Only subscribers buy
// them. Since 20261210150000_emith_top_up_any_amount.sql one payment buys any number of steps of a
// pack (250 for $3 a step, up to `max_quantity`), as often as the learner likes. Pure parts, tested
// with node (emith-packs.test.ts).

export type EmithPack = {
  slug: string;
  name: string;
  requests: number;
  price_cents: number;
  currency: string;
  /** The most steps in one payment (emith_packs.max_quantity; 20 before that migration). */
  max_quantity?: number | null;
};

/** Steps in one payment when the pack does not say (before 20261210150000). */
export const TOP_UP_MAX_STEPS = 20;

/** Who may buy a top-up: a learner on a paid plan (or an admin). */
export type EmithTopUpAccess = {
  canBuy: boolean;
  /** Bought requests left right now. */
  bought: number;
};

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JOD: "JD " };

/** "$3", "$2.50". */
export function packPrice(pack: Pick<EmithPack, "price_cents" | "currency">): string {
  const sym = SYMBOL[pack.currency] ?? `${pack.currency} `;
  const cents = Math.max(0, Math.round(pack.price_cents));
  return `${sym}${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

/** What one request costs in the pack, in cents, to one decimal ("1.2¢"). */
export function centsPerRequest(pack: Pick<EmithPack, "price_cents" | "requests">): string {
  if (!pack.requests) return "";
  const cents = pack.price_cents / pack.requests;
  return `${cents.toFixed(cents >= 10 ? 0 : 1)}¢`;
}

/** The pack sold on the pricing page: the cheapest active one (they come sorted). */
export function mainPack(packs: EmithPack[] | undefined): EmithPack | null {
  return packs?.find((p) => p.requests > 0 && p.price_cents > 0) ?? null;
}

/** The most steps one payment may buy (1 to 100). */
export function maxSteps(pack: Pick<EmithPack, "max_quantity">): number {
  const n = Math.floor(Number(pack.max_quantity ?? TOP_UP_MAX_STEPS));
  return Number.isFinite(n) ? Math.min(100, Math.max(1, n)) : TOP_UP_MAX_STEPS;
}

/** A step count kept inside 1..maxSteps (anything unreadable is one step). */
export function clampSteps(pack: Pick<EmithPack, "max_quantity">, steps: unknown): number {
  const n = Math.floor(Number(steps));
  return Number.isFinite(n) ? Math.min(maxSteps(pack), Math.max(1, n)) : 1;
}

/** What `steps` steps of the pack add and cost. */
export function stepsTotal(
  pack: Pick<EmithPack, "requests" | "price_cents" | "currency">,
  steps: number,
): { requests: number; price_cents: number; currency: string } {
  return {
    requests: pack.requests * steps,
    price_cents: pack.price_cents * steps,
    currency: pack.currency,
  };
}

/** Where a top-up is bought: `/checkout?pack=…`, with `&qty=…` past one step. */
export function topUpHref(pack: Pick<EmithPack, "slug">, steps = 1): string {
  const base = `/checkout?pack=${encodeURIComponent(pack.slug)}`;
  return steps > 1 ? `${base}&qty=${Math.floor(steps)}` : base;
}

/** A plan that is paid for (price, yearly price or one-time price above zero). */
export function isPaidPlan(
  plan:
    | { price_cents?: number | null; yearly_cents?: number | null; once_cents?: number | null }
    | null
    | undefined,
): boolean {
  if (!plan) return false;
  return (plan.price_cents ?? 0) > 0 || (plan.yearly_cents ?? 0) > 0 || (plan.once_cents ?? 0) > 0;
}
