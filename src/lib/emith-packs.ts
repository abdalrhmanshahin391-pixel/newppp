// Emith top-ups (20261204100000_emith_topups_board_requests.sql): Emith requests bought once, on top
// of a plan's monthly ones. They never expire and are used after the month's own. Only subscribers
// buy them. Pure parts, tested with node (emith-packs.test.ts).

export type EmithPack = {
  slug: string;
  name: string;
  requests: number;
  price_cents: number;
  currency: string;
};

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

/** Where a top-up is bought. */
export function topUpHref(pack: Pick<EmithPack, "slug">): string {
  return `/checkout?pack=${encodeURIComponent(pack.slug)}`;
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
