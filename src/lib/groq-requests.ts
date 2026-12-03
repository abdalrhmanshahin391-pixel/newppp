/** What the learner has left of this month's Emith (Groq) requests (groq_request_status()). */
export type GroqRequestStatus = {
  unlimited: boolean;
  /** The plan the allowance comes from ("admin" for admins). */
  plan?: string;
  used: number | null;
  /** null: no cap. */
  limit: number | null;
  /** Left of this month's own requests. */
  left: number | null;
  /**
   * Bought requests left (top-ups, 20261204100000_emith_topups_board_requests.sql): they never
   * expire and are used after the month's own. Missing before that file is applied.
   */
  bought?: number | null;
  /** "YYYY-MM", Amman time. */
  period: string;
  resetsAt: string | null;
};

/** What the learner reads when a request is turned away because their requests are used up. */
export const GROQ_REQUESTS_USED_TEXT =
  "خلصت طلبات Emith تبعتك. اشحن 250 طلب بـ$3 من صفحة الأسعار، أو استنى أول الشهر.";

/** A board Uzyra writes in a free conversation (a rule or a list of words) takes this many. */
export const EMITH_BOARD_REQUESTS = 5;

/** At or below this share of the month's requests (bought ones counted) the number warns. */
export const GROQ_LOW_SHARE = 0.2;

/** Bought requests left; 0 when there are none or the status does not say. */
export function boughtLeft(status: GroqRequestStatus | undefined): number {
  return Math.max(0, Number(status?.bought ?? 0) || 0);
}

/** Everything the learner can still use: this month's own and bought ones. null: no cap. */
export function totalLeft(status: GroqRequestStatus | undefined): number | null {
  if (!status || status.unlimited || status.limit === null || status.left === null) return null;
  return Math.max(0, status.left) + boughtLeft(status);
}

export function groqRequestLevel(status: GroqRequestStatus | undefined): "ok" | "low" | "out" {
  const left = totalLeft(status);
  if (left === null || !status || status.limit === null) return "ok";
  if (left <= 0) return "out";
  return left / Math.max(1, status.limit) <= GROQ_LOW_SHARE ? "low" : "ok";
}
