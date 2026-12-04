// Telling the learner that their Emith requests are running out, with a top-up button (Dec 2026).
// A toast, from the two places requests are taken: a written answer (useEmithServerFn) and a board
// in a call (RitaRealtimeV3). «Low» (a fifth of the month left, bought ones counted) is said once a
// month; «used up» each time a request is turned away for it. Pure parts tested with node
// (emith-alerts.test.ts).
import { toast } from "./toast.ts";
import {
  GROQ_REQUESTS_USED_TEXT,
  groqRequestLevel,
  totalLeft,
  type GroqRequestStatus,
} from "./groq-requests.ts";

/** Where a top-up is bought (emith_packs: emith_250). */
export const EMITH_TOP_UP_HREF = "/checkout?pack=emith_250";

const SEEN = "uzyra:emith-low:";
const TOAST_ID = "emith-level";

/** A reply or error from a request turned away because the learner's requests are used up. */
export function isEmithUsedUp(value: unknown): boolean {
  if (value instanceof Error) return value.message === GROQ_REQUESTS_USED_TEXT;
  if (!value || typeof value !== "object") return false;
  const reply = value as { code?: unknown; reason?: unknown; message?: unknown; error?: unknown };
  return (
    reply.code === "groq_requests_used" ||
    reply.reason === "used" ||
    reply.message === GROQ_REQUESTS_USED_TEXT ||
    reply.error === GROQ_REQUESTS_USED_TEXT
  );
}

/** What the toast says; `left` is what is left of the month's and bought requests together. */
export function emithAlertText(level: "low" | "out", left: number, ar: boolean) {
  const n = left.toLocaleString(ar ? "ar-JO" : "en-US");
  if (level === "out")
    return ar
      ? {
          title: "خلصت طلبات Emith تبعتك",
          description: "اشحن 250 طلب وكمّل، أو استنى أول الشهر.",
          action: "اشحن",
        }
      : {
          title: "Your Emith requests are used up",
          description: "Top up 250 requests to carry on, or wait for the 1st.",
          action: "Top up",
        };
  return ar
    ? {
        title: `قرّبت تخلص طلبات Emith: باقيلك ${n}`,
        description: "بتقدر تشحن 250 طلب بأي وقت من الأسعار.",
        action: "اشحن",
      }
    : {
        title: `Emith requests are running low: ${n} left`,
        description: "You can top up 250 requests any time.",
        action: "Top up",
      };
}

const arabicPage = () =>
  typeof document !== "undefined" && document.documentElement.lang.startsWith("ar");

function show(level: "low" | "out", left: number) {
  const text = emithAlertText(level, left, arabicPage());
  const data = {
    id: TOAST_ID,
    description: text.description,
    duration: 10_000,
    // A new tab: a call or a book open here goes on.
    action: {
      label: text.action,
      onClick: () => void window.open(EMITH_TOP_UP_HREF, "_blank", "noopener"),
    },
  };
  if (level === "out") toast.error(text.title, data);
  else toast.warning(text.title, data);
}

/** A request was turned away: the requests are used up. */
export function alertEmithUsedUp() {
  show("out", 0);
}

/** After requests were taken: warn once a month when a fifth or less is left. */
export function alertEmithLow(status: GroqRequestStatus | undefined) {
  if (!status || groqRequestLevel(status) !== "low") return;
  const key = `${SEEN}${status.period || "now"}`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
  } catch {
    // Storage blocked (a private window): warn anyway.
  }
  show("low", totalLeft(status) ?? 0);
}
