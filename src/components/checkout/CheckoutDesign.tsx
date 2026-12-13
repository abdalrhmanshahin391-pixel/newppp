// The checkout in two halves, like a hosted card checkout, in the home page's language: a dark order
// summary with the home hero's field of marks (white here) and the payment form on white.
// The payment form is Paddle's own inline checkout (Paddle is the Merchant of Record and takes the
// card, Apple Pay, Google Pay or PayPal inside its frame; our page never sees card details). The
// summary on the left follows Paddle's totals (tax and promotion codes included) as they change.
// The same page sells an Emith top-up (?pack=emith_250&qty=4): requests on top of a plan, for
// subscribers only, in steps of the pack (250 for $3 a step) chosen here with − / +; the plan stays as
// it is, and the learner may buy again whenever they like.
// A learner who already pays for a plan and picks another one is not sold a second subscription:
// the page shows what is due today and changes the running subscription instead (switchMyPlan).
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ChevronDown, Loader2, Minus, Plus, X } from "lucide-react";
import { RitaCube } from "@/components/rita-study/RitaCube";
import { useDotField } from "@/components/page-hero/useDotField";
import { useAuth } from "@/hooks/useAuth";
import { EMITH_BOARD_REQUESTS } from "@/lib/groq-requests";
import { listEmithPacks, myEmithTopUp } from "@/lib/emith-packs.functions";
import { clampSteps, maxSteps, stepsTotal } from "@/lib/emith-packs";
import { listPlans } from "@/lib/plans.functions";
import { getPaddleEnvironment, initializePaddle, onPaddleEvent } from "@/lib/paddle";
import { money as amount, totalsFromEvent, type CheckoutTotals } from "@/lib/paddle-checkout";
import { checkoutPrice, switchMyPlan } from "@/utils/payments.functions";
import "./checkout.css";

type Rung = {
  slug: string;
  name: string;
  price_cents: number;
  currency?: string;
  free_talk_seconds: number;
  free_talk_period: "monthly" | "lifetime" | "daily";
  max_groq_requests?: number | null;
};

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JOD: "JD " };
const money = (cents: number, currency = "USD") =>
  `${SYMBOL[currency] ?? `${currency} `}${(cents / 100).toFixed(2)}`;
const shortName = (name: string) => name.replace(/^Uzywa\s+/i, "") || name;

/** The class Paddle draws its inline checkout into (Paddle finds it by class name). */
const FRAME = "co-paddle-frame";

type Phase = "signin" | "loading" | "ready" | "error" | "switch" | "done";

/** Paddle.js error events say what went wrong in a few places. */
function eventError(data: any, fallback: string): string {
  const msg =
    data?.error?.detail || data?.error?.message || data?.detail || data?.message || data?.error;
  return typeof msg === "string" && msg.trim() ? msg : fallback;
}

export function CheckoutDesign({
  slug,
  pack = "",
  qty = 1,
  billing = "three_months",
}: {
  slug: string;
  pack?: string;
  /** Steps of the top-up asked for (from the pricing page); changed here with − / +. */
  qty?: number;
  /** The period asked for on the pricing page (Uzywa plans are monthly). */
  billing?: string;
}) {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const fetchPlans = useServerFn(listPlans);
  const { data, isLoading: plansLoading } = useQuery({
    queryKey: ["plans"],
    staleTime: 60_000,
    queryFn: async () => (await fetchPlans()) as unknown as Rung[],
  });
  // An Emith top-up instead of a plan: what is sold, and whether this learner may buy it.
  const fetchPacks = useServerFn(listEmithPacks);
  const fetchTopUp = useServerFn(myEmithTopUp);
  const packs = useQuery({
    queryKey: ["emith-packs"],
    staleTime: 60_000,
    enabled: Boolean(pack),
    queryFn: () => fetchPacks(),
  });
  const access = useQuery({
    queryKey: ["emith-top-up", user?.id ?? "anon"],
    enabled: Boolean(pack && user),
    queryFn: () => fetchTopUp(),
  });
  const topUp = pack ? (packs.data ?? []).find((p) => p.slug === pack) : undefined;
  const [stepsAsked, setSteps] = useState(qty);
  const steps = topUp ? clampSteps(topUp, stepsAsked) : 1;
  const order = topUp ? stepsTotal(topUp, steps) : null;
  // Signed in on a free plan: top-ups are for subscribers.
  const notSubscribed = Boolean(topUp && user && access.data && !access.data.canBuy);
  const isLoading = pack ? packs.isLoading : plansLoading;
  // The paid plans with daily call time, cheapest first: Uzywa, Plus, Pro, Max. Books Reader (no
  // calls) can be bought here too, but is not one of the switcher's steps.
  const paid = useMemo(() => (data ?? []).filter((p) => p.price_cents > 0), [data]);
  const rungs = useMemo(
    () =>
      paid
        .filter((p) => p.free_talk_period === "daily" && p.free_talk_seconds > 0)
        .sort((a, b) => a.price_cents - b.price_cents),
    [paid],
  );
  const plan = paid.find((p) => p.slug === slug) ?? rungs[0];
  const onLadder = Boolean(plan && rungs.some((p) => p.slug === plan.slug));
  const currency = (pack ? topUp?.currency : plan?.currency) ?? "USD";
  const price = plan ? money(plan.price_cents, currency) : "";


  const summary = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const levels = useRef({ input: 0, output: 0 });
  useDotField(summary, canvas, "#ffffff");

  const [details, setDetails] = useState(false);
  const [promoOpen, setPromoOpen] = useState(false);
  const [promo, setPromo] = useState("");
  const [promoNote, setPromoNote] = useState("");

  // ------------------------------------------------------------------ Paddle
  const env = getPaddleEnvironment();
  const getPrice = useServerFn(checkoutPrice);
  const changePlan = useServerFn(switchMyPlan);
  const [phase, setPhase] = useState<Phase>("signin");
  const [error, setError] = useState("");
  const [totals, setTotals] = useState<CheckoutTotals | null>(null);
  const [attempt, setAttempt] = useState(0);
  // A running subscription, when this learner already pays for a plan.
  const [currentPlan, setCurrentPlan] = useState<string | null>(null);
  const [switchDue, setSwitchDue] = useState<{ cents: number; currency: string } | null>(null);
  const [switching, setSwitching] = useState(false);
  const [samePlan, setSamePlan] = useState(false);
  // The open checkout's price and the code Paddle accepted, for updates (quantity, promotion code).
  const openPrice = useRef<string | null>(null);
  const appliedCode = useRef<string | null>(null);
  const pendingCode = useRef<string | null>(null);
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  const item = pack
    ? topUp
      ? ({ kind: "pack", slug: topUp.slug } as const)
      : null
    : plan
      ? ({ kind: "plan", slug: plan.slug } as const)
      : null;
  const itemKey = item ? `${item.kind}:${item.slug}` : "";
  // A top-up waits until we know this learner may buy one.
  const packReady = !pack || (access.isFetched && !notSubscribed);

  const successPath =
    item?.kind === "plan" ? `/checkout/success?plan=${item.slug}` : "/checkout/success?pack=1";

  const settlePromo = (note: string) => {
    if (pendingTimer.current) clearTimeout(pendingTimer.current);
    pendingTimer.current = null;
    pendingCode.current = null;
    setPromoNote(note);
  };

  // Paddle's events: totals for the summary, the form being ready, codes, completion.
  useEffect(
    () =>
      onPaddleEvent(({ name, data: ev }) => {
        const next = totalsFromEvent(ev);
        if (next) setTotals(next);
        if (name === "checkout.loaded") {
          setPhase("ready");
          setError("");
        }
        if (next && pendingCode.current) {
          if (next.discountCode?.toUpperCase() === pendingCode.current) {
            appliedCode.current = next.discountCode;
            settlePromo(`Code ${next.discountCode} applied.`);
          } else if (name !== "checkout.loaded") {
            settlePromo("That code does not work for this order.");
          }
        }
        if (name === "checkout.discount.removed") appliedCode.current = null;
        if (name === "checkout.error") {
          if (pendingCode.current) {
            settlePromo(eventError(ev, "That code does not work for this order."));
          } else {
            setError(eventError(ev, "The payment form could not open. Please try again."));
            setPhase((p) => (p === "loading" ? "error" : p));
          }
        }
        if (name === "checkout.payment.failed") {
          setError(
            eventError(ev, "The payment did not go through. Nothing was charged; please try again."),
          );
        }
        if (name === "checkout.completed") {
          setPhase("done");
          // Paddle shows its own thank-you inside the frame; then our page confirms the plan.
          setTimeout(() => {
            window.location.assign(successPath);
          }, 1200);
        }
      }),
    [successPath],
  );

  // Open Paddle's form for this plan or top-up (again when the plan or the learner changes).
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setPhase("signin");
      return;
    }
    if (!item || !packReady) return;
    let cancelled = false;
    (async () => {
      setPhase("loading");
      setError("");
      setTotals(null);
      setSwitchDue(null);
      setSamePlan(false);
      appliedCode.current = null;
      openPrice.current = null;
      try {
        const res = await getPrice({
          data: { kind: item.kind, slug: item.slug, billing, environment: env },
        });
        if (cancelled) return;
        if (!res.ok) {
          setError(res.error);
          setPhase("error");
          return;
        }
        if (item.kind === "plan" && res.currentPlan !== null) {
          setCurrentPlan(res.currentPlan);
          setPhase("switch");
          const preview = await changePlan({
            data: { planSlug: item.slug, environment: env, preview: true },
          });
          if (cancelled) return;
          if (!preview.ok) setError(preview.error);
          else if (preview.samePlan) setSamePlan(true);
          else setSwitchDue({ cents: preview.dueTodayCents, currency: preview.currency });
          return;
        }
        setCurrentPlan(null);
        await initializePaddle(res.environment);
        if (cancelled) return;
        try {
          window.Paddle.Checkout.close();
        } catch {
          /* nothing open */
        }
        const frame = document.getElementsByClassName(FRAME)[0] as HTMLElement | undefined;
        if (!frame) throw new Error("Please refresh the page to open the payment form.");
        frame.innerHTML = "";
        openPrice.current = res.paddlePriceId;
        window.Paddle.Checkout.open({
          items: [
            { priceId: res.paddlePriceId, quantity: item.kind === "pack" ? stepsRef.current : 1 },
          ],
          ...(user.email ? { customer: { email: user.email } } : {}),
          customData:
            item.kind === "plan"
              ? { userId: user.id, planSlug: item.slug }
              : { userId: user.id, packSlug: item.slug },
          settings: {
            displayMode: "inline",
            variant: "one-page",
            frameTarget: FRAME,
            frameInitialHeight: 450,
            frameStyle: "width:100%; min-width:286px; background-color:transparent; border:none;",
            allowLogout: false,
            showAddDiscounts: false,
          },
        });
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "The payment form could not open.");
        setPhase("error");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.id, itemKey, packReady, billing, env, attempt]);

  // Close Paddle's form when the learner leaves the page.
  useEffect(
    () => () => {
      try {
        window.Paddle?.Checkout?.close?.();
      } catch {
        /* nothing open */
      }
    },
    [],
  );

  /** Sends the current item, quantity and code to the open form. */
  const updateOpenCheckout = (discountCode: string | null) => {
    if (!openPrice.current || phase !== "ready") return false;
    window.Paddle.Checkout.updateCheckout({
      items: [{ priceId: openPrice.current, quantity: pack ? stepsRef.current : 1 }],
      discountCode,
    });
    return true;
  };

  // A top-up's − / + changes the open form's quantity.
  useEffect(() => {
    if (pack) updateOpenCheckout(appliedCode.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps]);

  const applyPromo = () => {
    const code = promo.trim().toUpperCase();
    if (!code) return;
    if (!user) return signIn();
    if (phase !== "ready") {
      setPromoNote("Wait for the payment form to open, then apply the code.");
      return;
    }
    pendingCode.current = code;
    setPromoNote("Checking the code…");
    if (pendingTimer.current) clearTimeout(pendingTimer.current);
    pendingTimer.current = setTimeout(
      () => settlePromo("That code does not work for this order."),
      8000,
    );
    updateOpenCheckout(code);
  };

  const removePromo = () => {
    setPromoOpen(false);
    setPromo("");
    setPromoNote("");
    pendingCode.current = null;
    if (appliedCode.current) {
      appliedCode.current = null;
      updateOpenCheckout(null);
    }
  };

  const confirmSwitch = async () => {
    if (!plan) return;
    setSwitching(true);
    setError("");
    try {
      const res = await changePlan({
        data: { planSlug: plan.slug, environment: env, preview: false },
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      window.location.assign(`/checkout/success?plan=${plan.slug}`);
    } catch {
      setError("Your plan did not change. Please try again.");
    } finally {
      setSwitching(false);
    }
  };

  const signIn = () =>
    navigate({
      to: "/login",
      search: {
        next: pack
          ? `/checkout?pack=${pack}${steps > 1 ? `&qty=${steps}` : ""}`
          : `/checkout?plan=${plan?.slug ?? slug}`,
      } as never,
    });

  const choose = (next: string) =>
    navigate({
      to: "/checkout",
      search: { plan: next, billing } as never,
      replace: true,
    });

  const currentName =
    (currentPlan && (data ?? []).find((p) => p.slug === currentPlan)?.name) || "your plan";

  const minutes = plan ? Math.round(plan.free_talk_seconds / 60) : 0;
  const groq =
    plan?.max_groq_requests === null || plan?.max_groq_requests === undefined
      ? "Unlimited"
      : plan.max_groq_requests.toLocaleString("en-US");

  // Subtotal, promotion code, tax and total: the same for a plan and a top-up. Paddle's figures
  // once its form is open (tax depends on the buyer's country), our list price before that.
  const orderLines = (listTotal: string) => {
    const t = phase === "ready" || phase === "done" ? totals : null;
    return (
      <div className="co-lines">
        <div className="co-line">
          <span>Subtotal</span>
          <span>{t ? amount(t.subtotal, t.currency) : listTotal}</span>
        </div>
        {t && t.discount > 0 && (
          <div className="co-line">
            <span>Discount{t.discountCode ? ` (${t.discountCode})` : ""}</span>
            <span>{amount(-t.discount, t.currency)}</span>
          </div>
        )}
        {phase !== "switch" &&
          (promoOpen ? (
            <div className="co-promo">
              <input
                value={promo}
                onChange={(e) => setPromo(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === "Enter") applyPromo();
                }}
                placeholder="Promotion code"
                aria-label="Promotion code"
                maxLength={32}
                autoFocus
              />
              <button
                type="button"
                className="co-promo-apply"
                disabled={!promo.trim() || Boolean(pendingCode.current)}
                onClick={applyPromo}
              >
                Apply
              </button>
              <button
                type="button"
                className="co-promo-x"
                aria-label="Remove promotion code"
                onClick={removePromo}
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <button type="button" className="co-promo-open" onClick={() => setPromoOpen(true)}>
              Add promotion code
            </button>
          ))}
        {promoNote && (
          <p className="co-promo-note" role="status">
            {promoNote}
          </p>
        )}
        <div className="co-line co-muted">
          <span>Tax</span>
          <span>{t ? amount(t.tax, t.currency) : "Worked out at payment"}</span>
        </div>
        <div className="co-line co-total">
          <span>Total due today</span>
          <span>
            {phase === "switch" && switchDue
              ? money(switchDue.cents, switchDue.currency)
              : t
                ? amount(t.total, t.currency)
                : listTotal}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="co">
      {/* ------------------------------------------------------------ the order, dark */}
      <section ref={summary} className="co-sum" data-open={details ? "on" : undefined}>
        <canvas ref={canvas} className="co-field" aria-hidden="true" />
        <div className="co-sum-in">
          <div className="co-brand">
            <Link to="/pricing" className="co-back" aria-label="Back to plans">
              <ArrowLeft size={18} />
            </Link>
            <span className="co-cube" aria-hidden="true">
              <RitaCube levelsRef={levels} mode="idle" label="" />
            </span>
            <span className="co-brand-name">Uzywa</span>
          </div>

          {isLoading && !(pack ? topUp : plan) ? (
            <div className="co-skeleton" aria-label="Loading your order" />
          ) : pack ? (
            !topUp ? (
              <p className="co-empty">
                This top-up is not on sale right now. <Link to="/pricing">See the plans</Link>.
              </p>
            ) : (
              <>
                <h1 className="co-sub">Top up Emith</h1>
                <div className="co-price-row">
                  <p className="co-price">
                    <span key={order!.price_cents} className="co-price-num">
                      {money(order!.price_cents, order!.currency)}
                    </span>
                    <span className="co-per">
                      {order!.requests.toLocaleString("en-US")}
                      <br />
                      requests
                    </span>
                  </p>
                  <button
                    type="button"
                    className="co-details"
                    aria-expanded={details}
                    onClick={() => setDetails((v) => !v)}
                  >
                    Details <ChevronDown size={16} />
                  </button>
                </div>

                <div className="co-more">
                  <div className="co-qty" role="group" aria-label="How many Emith requests">
                    <button
                      type="button"
                      aria-label={`${topUp.requests.toLocaleString("en-US")} fewer`}
                      disabled={steps <= 1}
                      onClick={() => setSteps(steps - 1)}
                    >
                      <Minus size={16} aria-hidden="true" />
                    </button>
                    <span aria-live="polite">
                      {order!.requests.toLocaleString("en-US")} requests
                    </span>
                    <button
                      type="button"
                      aria-label={`${topUp.requests.toLocaleString("en-US")} more`}
                      disabled={steps >= maxSteps(topUp)}
                      onClick={() => setSteps(steps + 1)}
                    >
                      <Plus size={16} aria-hidden="true" />
                    </button>
                    <small>
                      {money(topUp.price_cents, topUp.currency)} for every{" "}
                      {topUp.requests.toLocaleString("en-US")}
                    </small>
                  </div>
                  <div className="co-item">
                    <div className="co-item-top">
                      <div>
                        <p className="co-item-name">
                          {order!.requests.toLocaleString("en-US")} Emith requests
                        </p>
                        <p className="co-muted">A top-up, your plan stays the same</p>
                        <p className="co-muted">Used after your monthly requests</p>
                      </div>
                      <span className="co-item-price">
                        {money(order!.price_cents, order!.currency)}
                      </span>
                    </div>
                    <div className="co-figs">
                      <div>
                        <b>{order!.requests.toLocaleString("en-US")}</b>
                        <span>Emith requests</span>
                      </div>
                      <div>
                        <b>{Math.floor(order!.requests / EMITH_BOARD_REQUESTS)}</b>
                        <span>boards in calls</span>
                      </div>
                    </div>
                    <p className="co-muted co-keep">
                      They don't expire while you're subscribed. Buy again whenever you like.
                    </p>
                  </div>
                  {orderLines(money(order!.price_cents, order!.currency))}
                </div>
              </>
            )
          ) : !plan ? (
            <p className="co-empty">
              We could not load the plans. <Link to="/pricing">Choose one here</Link>.
            </p>
          ) : (
            <>
              <h1 className="co-sub">Subscribe to {plan.name}</h1>
              <div className="co-price-row">
                <p className="co-price">
                  <span key={plan.slug} className="co-price-num">
                    {price}
                  </span>
                  <span className="co-per">
                    per
                    <br />
                    month
                  </span>
                </p>
                <button
                  type="button"
                  className="co-details"
                  aria-expanded={details}
                  onClick={() => setDetails((v) => !v)}
                >
                  Details <ChevronDown size={16} />
                </button>
              </div>

              <div className="co-more">
                {onLadder && rungs.length > 1 && (
                  <div className="co-rungs" role="radiogroup" aria-label="Plan">
                    {rungs.map((r) => (
                      <button
                        key={r.slug}
                        type="button"
                        role="radio"
                        aria-checked={r.slug === plan.slug}
                        className="co-rung"
                        onClick={() => choose(r.slug)}
                      >
                        {shortName(r.name)}
                      </button>
                    ))}
                  </div>
                )}

                <div className="co-item">
                  <div className="co-item-top">
                    <div>
                      <p className="co-item-name">{plan.name}</p>
                      <p className="co-muted">{plan.name} monthly subscription</p>
                      <p className="co-muted">Billed monthly</p>
                    </div>
                    <span className="co-item-price">{price}</span>
                  </div>
                  <div className="co-figs">
                    {minutes > 0 ? (
                      <div>
                        <b>{minutes} min</b>
                        <span>of calls every day</span>
                      </div>
                    ) : (
                      <div>
                        <b>Books</b>
                        <span>read with Uzywa beside you</span>
                      </div>
                    )}
                    <div>
                      <b>{groq}</b>
                      <span>Emith requests a month</span>
                    </div>
                  </div>
                </div>

                {orderLines(price)}
              </div>
            </>
          )}

          <p className="co-powered">
            Powered by <b>Paddle</b>
            <span aria-hidden="true">|</span>
            <Link to="/terms">Terms</Link>
            <Link to="/privacy-policy">Privacy</Link>
          </p>
        </div>
      </section>

      {/* ------------------------------------------------------------ the form, white */}
      <section className="co-pay">
        <div className="co-pay-in">
          {notSubscribed && (
            <p className="co-only" role="note">
              Top-ups are for subscribers. <Link to="/pricing">Choose a plan</Link> first, then come
              back for more Emith requests.
            </p>
          )}

          <h2 className="co-h co-h-first">Contact information</h2>
          <div className="co-email">
            <span>Email</span>
            {user?.email ? (
              <span className="co-email-v">{user.email}</span>
            ) : (
              <button type="button" className="co-signin" onClick={signIn}>
                {authLoading ? "…" : "Sign in to continue"}
              </button>
            )}
          </div>

          {phase === "switch" ? (
            <div className="co-switch">
              <h2 className="co-h">Change your plan</h2>
              {samePlan ? (
                <p className="co-note">
                  You are already on {plan?.name}.{" "}
                  <Link to="/settings" search={{ section: "plan" } as never}>
                    See your plan
                  </Link>
                  .
                </p>
              ) : (
                <>
                  <p className="co-switch-text">
                    You already pay for {currentName}. We move that subscription to {plan?.name}{" "}
                    instead of starting a second one, using the card you already gave Paddle.
                  </p>
                  <p className="co-switch-text">
                    {switchDue
                      ? switchDue.cents > 0
                        ? `Due today: ${money(switchDue.cents, switchDue.currency)} for the rest of this month. Then ${price} every month.`
                        : `Nothing is due today; the rest of this month counts toward ${plan?.name}. Then ${price} every month.`
                      : error
                        ? ""
                        : "Working out what is due today…"}
                  </p>
                  <button
                    type="button"
                    className="co-paybtn"
                    disabled={!switchDue || switching}
                    onClick={() => void confirmSwitch()}
                  >
                    {switching ? <Loader2 size={17} className="co-spin" /> : null}
                    Switch to {plan ? shortName(plan.name) : ""}
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              <h2 className="co-h">Payment</h2>
              {phase === "signin" && !authLoading && (
                <p className="co-note">Sign in first, then the secure payment form opens here.</p>
              )}
              {phase === "loading" && (
                <p className="co-frame-wait" role="status">
                  <Loader2 size={18} className="co-spin" /> Opening the secure payment form…
                </p>
              )}
              {/* Paddle draws its form here: card, Apple Pay, Google Pay or PayPal. */}
              <div className={`${FRAME} co-frame`} data-phase={phase} />
            </>
          )}

          {error && (
            <div className="co-note co-note-error" role="alert">
              <p>{error}</p>
              {phase === "error" && (
                <button
                  type="button"
                  className="co-retry"
                  onClick={() => setAttempt((n) => n + 1)}
                >
                  Try again
                </button>
              )}
            </div>
          )}

          <p className="co-legal">
            {pack
              ? "By paying, you authorise Uzywa to charge you once for this top-up. It does not renew; buy again whenever you like."
              : "By subscribing, you authorise Uzywa to charge you every month until you cancel. Cancel any time in Settings."}
          </p>

          <p className="co-mor">
            Our order process is conducted by our online reseller Paddle.com, the Merchant of Record
            for all our orders. See our <Link to="/terms">Terms</Link>,{" "}
            <Link to="/privacy-policy">Privacy notice</Link> and{" "}
            <Link to="/refund-policy">Refund policy</Link>.
          </p>
        </div>
      </section>
    </div>
  );
}
