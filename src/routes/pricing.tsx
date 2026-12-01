import { BooksReaderCard } from "@/components/pricing/BooksReaderCard";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BookOpen,
  Check,
  ChevronDown,
  GraduationCap,
  ListChecks,
  Phone,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { periodSuffix, planBillingMonths } from "@/lib/plan-billing";
import { ProHeader } from "@/components/home/procreate/ProHeader";
import { OfferRibbon, discountPercent, offerLive } from "@/components/pricing/offer";
import { myPlanUsage, listPlans, type PlanRow } from "@/lib/plans.functions";
import { useAuth } from "@/hooks/useAuth";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import { updateSiteSettings } from "@/lib/site-settings.functions";
import { useQueryClient } from "@tanstack/react-query";
import "@/components/pricing/pricing.css";

export const Route = createFileRoute("/pricing")({
  loader: async () => {
    try {
      const plans = (await listPlans()) as FullPlan[];
      return { plans };
    } catch {
      return { plans: undefined };
    }
  },
  head: () => ({
    meta: [
      { title: "Uzyra plans: talk with Uzyra every day, and every study tool" },
      {
        name: "description",
        content:
          "Start free, or get Uzyra for $23 a month: 30 minutes of voice calls with Uzyra every day, path lessons, book study, lecture questions and every study tool.",
      },
      { property: "og:title", content: "Choose your smart study plan | Uzyra" },
      {
        property: "og:description",
        content: "30 minutes with Uzyra every day, path lessons, book study and every study tool.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PricingPage,
});

type FullPlan = PlanRow & {
  currency?: string;
  cta_label?: string | null;
  perks?: string[] | null;
  published?: boolean;
  highlight?: boolean;
  feature_ai_import?: boolean;
  feature_review?: boolean;
  feature_lecture_qgen?: boolean;
  feature_archive_qgen?: boolean;
  feature_all_in_one?: boolean;
  billing_kind?: "monthly" | "lifetime";
  once_cents?: number;
  paddle_price_monthly?: string | null;
  paddle_price_yearly?: string | null;
  paddle_price_once?: string | null;
  ribbon_label?: string | null;
  ribbon_color?: string | null;
  compare_cents?: number | null;
  offer_ends_at?: string | null;
  /** Groq requests a month; null = no cap. */
  max_groq_requests?: number | null;
};

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", JOD: "JD " };

function money(cents: number, currency = "USD") {
  const sym = SYMBOL[currency] ?? `${currency} `;
  if (cents === 0) return `${sym}0`;
  return `${sym}${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

type Billing = "three_months" | "yearly" | "once";

/** A plan's call time, as the card's first figure: minutes a day, or minutes to try Uzyra once. */
function callTime(p: FullPlan): { value: string; label: string } {
  const minutes = Math.round((p.free_talk_seconds ?? 0) / 60);
  if (p.free_talk_period === "daily")
    return { value: `${minutes} min`, label: "of calls every day" };
  if (p.free_talk_period === "lifetime")
    return { value: `${minutes} min`, label: "of calls to try Uzyra" };
  return { value: `${minutes} min`, label: "of calls a month" };
}

/** The plan has voice calls with Uzyra (Books Reader has none). */
const talks = (p: FullPlan) => (p.free_talk_seconds ?? 0) > 0;

/** Books Reader: a plan for readers, shown in a card of its own under the Uzyra plans. */
const BOOKS_READER = "books_reader";

/** The most call time in a month, for the table: a day's minutes × 30. */
function callsAMonth(p: FullPlan): string {
  if (!talks(p)) return "—";
  const minutes = Math.round((p.free_talk_seconds ?? 0) / 60);
  if (p.free_talk_period === "daily") return `${(minutes * 30).toLocaleString("en-US")} min`;
  if (p.free_talk_period === "lifetime") return `${minutes} min once`;
  return `${minutes.toLocaleString("en-US")} min`;
}

/** Emith requests a month (counted by `max_groq_requests`), as the card's second figure. */
function groqRequests(p: FullPlan): string {
  const cap = p.max_groq_requests;
  return cap === null || cap === undefined ? "Unlimited" : cap.toLocaleString("en-US");
}

/** What every plan includes; plans differ only in call time and Emith requests. */
const INCLUDED = [
  "Free conversation with Uzyra",
  "Path lessons by voice",
  "Book study with Uzyra",
  "Path exercises",
];

/** The comparison table: every value comes from the plan in the admin. */
const COMPARE: {
  title: string;
  rows: { label: string; value: (p: FullPlan) => string | true }[];
}[] = [
  {
    title: "Calls with Uzyra",
    rows: [
      {
        label: "Every day",
        value: (p) => (p.free_talk_period === "daily" && talks(p) ? callTime(p).value : "—"),
      },
      { label: "In a month, at most", value: callsAMonth },
      { label: "Free conversation", value: (p) => (talks(p) ? true : "—") },
      { label: "Path lessons by voice", value: (p) => (talks(p) ? true : "—") },
      { label: "Book study with Uzyra by voice", value: (p) => (talks(p) ? true : "—") },
    ],
  },
  {
    title: "Emith requests",
    rows: [
      { label: "Requests a month", value: groqRequests },
      { label: "Explain a line or translate a page", value: () => true },
      { label: "Book reading: meaning, pronunciation, flashcards", value: () => true },
      { label: "Exercise checks and word games", value: () => true },
    ],
  },
];

/** The services, under the table. Keep every line true for Uzyra. */
const SERVICES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Phone,
    title: "Free conversation",
    text: "Talk with Uzyra about anything, in Jordanian Arabic and the language you learn. She answers out loud and corrects you kindly.",
  },
  {
    icon: GraduationCap,
    title: "Path lessons by voice",
    text: "Lessons made from real books, level by level. Uzyra opens each one and teaches it out loud.",
  },
  {
    icon: BookOpen,
    title: "Book study",
    text: "Read a guide with Uzyra beside it. Select a line to have it explained, translated or broken down.",
  },
  {
    icon: ListChecks,
    title: "Path exercises",
    text: "Questions and film clips between lessons, with sounds, a score and another try.",
  },
];

/** How the two allowances are counted, in plain words. */
const COUNTING: { icon: LucideIcon; title: string; text: string; examples: string[] }[] = [
  {
    icon: Phone,
    title: "Call minutes",
    text: "A call counts from the moment it starts until it ends, the same in free conversation, path lessons and book study. Your minutes come back whole every day at midnight (Amman time); minutes you don't use are not carried over.",
    examples: [
      "A 10-minute lesson uses 10 minutes",
      "One call lasts up to an hour",
      "The free plan has 10 minutes, once",
    ],
  },
  {
    icon: Sparkles,
    title: "Emith requests",
    text: "Every written answer from Emith, Uzyra's study partner, is one request. Voice calls never use requests. Requests come back on the 1st of every month (Amman time).",
    examples: [
      "Explaining or translating a line in a book",
      "Checking an exercise or making practice cards",
      "A word game round or a whiteboard step",
    ],
  },
];

/** Questions under the services. Edit the wording here; keep every answer true for Uzyra. */
const QUESTIONS: { q: string; a: string; packs?: boolean }[] = [
  {
    q: "Can I start for free?",
    a: "Yes. The free plan needs no payment. Move to a paid plan when you need more.",
  },
  {
    q: "How does the daily call time work?",
    a: "Each plan has its own minutes a day. Free conversation, path lessons and book study all use the same time, counted from when a call starts until it ends. It comes back whole every day at midnight (Amman time); minutes you don't use are not carried over.",
  },
  {
    q: "What is an Emith request?",
    a: "One written answer from Emith: explaining or translating a line in a book, checking an exercise, a word game round, a whiteboard step. Voice calls are counted in minutes, never in requests. Requests come back on the 1st of every month.",
  },
  {
    q: "Can I move to a bigger plan?",
    a: "Yes, any time. The bigger plan's minutes and requests start right away.",
  },
  {
    q: "Can I cancel any time?",
    a: "Yes. Subscriptions can be cancelled any time.",
  },
  {
    q: "Do credit packs expire?",
    a: "No. A pack is paid once and never expires. When it runs out, buy it again and the credits add on top.",
    packs: true,
  },
  {
    q: "Where do I see what I have left?",
    a: "Your balance and allowances are in Settings, under Plan.",
  },
];

/**
 * Sample plans for /pricing?demo=1: three plans shaped like the reference page (names, prices and
 * list lengths) so the layout can be seen before real plans are written. Never sold: the buttons
 * do nothing in the preview.
 */
const DEMO_PLANS: FullPlan[] = [
  {
    slug: "demo-free",
    free_talk_seconds: 600,
    free_talk_period: "lifetime",
    name: "Free",
    tagline: "For trying Uzyra. No card needed.",
    price_cents: 0,
    yearly_cents: 0,
    max_flashcards: 100,
    max_summaries: 3,
    max_ai_questions: 50,
    max_todo_tasks: 20,
    max_calendar_items: 20,
    max_groups: 1,
    max_all_in_one_lectures: 0,
    max_all_in_one_questions: 0,
    max_archive_questions: 0,
    todo_full: false,
    rich_cards: false,
    feature_lecture_qgen: true,
    feature_archive_qgen: false,
    feature_all_in_one: false,
    sort: 1,
    billing_kind: "monthly",
    published: true,
    currency: "USD",
    cta_label: "Try for free",
    perks: ["Make your own flashcards", "100 AI credits to start", "1 classroom"],
  },
  {
    slug: "demo-pro",
    free_talk_seconds: 21600,
    free_talk_period: "monthly",
    name: "Pro",
    tagline: "For one person, billed yearly.",
    highlight: true,
    price_cents: 2000,
    yearly_cents: 6400,
    max_flashcards: 3000,
    max_summaries: 60,
    max_ai_questions: 3000,
    max_todo_tasks: null,
    max_calendar_items: null,
    max_groups: 5,
    max_all_in_one_lectures: 30,
    max_all_in_one_questions: 0,
    max_archive_questions: 500,
    todo_full: true,
    rich_cards: true,
    feature_lecture_qgen: true,
    feature_archive_qgen: true,
    feature_all_in_one: true,
    sort: 2,
    billing_kind: "monthly",
    published: true,
    currency: "USD",
    cta_label: "Try for free",
    perks: [
      "3-day free trial. Cancel before day 3 and pay nothing.",
      "Everything in Free",
      "3,000 AI credits a month",
      "5 classrooms",
    ],
  },
  {
    slug: "demo-team",
    free_talk_seconds: 36000,
    free_talk_period: "monthly",
    name: "Team",
    tagline: "For a team, per seat, billed yearly.",
    price_cents: 3200,
    yearly_cents: 10200,
    max_flashcards: null,
    max_summaries: null,
    max_ai_questions: 5000,
    max_todo_tasks: null,
    max_calendar_items: null,
    max_groups: null,
    max_all_in_one_lectures: 100,
    max_all_in_one_questions: 0,
    max_archive_questions: 2000,
    todo_full: true,
    rich_cards: true,
    feature_lecture_qgen: true,
    feature_archive_qgen: true,
    feature_all_in_one: true,
    sort: 3,
    billing_kind: "monthly",
    published: true,
    currency: "USD",
    cta_label: "Try for free",
    perks: [
      "3-day free trial. Cancel before day 3 and pay nothing.",
      "Everything in Pro",
      "5,000 AI credits a month per seat",
      "Unlimited classrooms",
      "Shared decks and team calendar",
    ],
  },
];

function PricingPage() {
  const loaderData = Route.useLoaderData();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [billing, setBilling] = useState<Billing>("three_months");
  const usageFn = useServerFn(myPlanUsage);
  const settings = useSiteSettings();
  const saveSettings = useServerFn(updateSiteSettings);
  const qc = useQueryClient();
  const [savingPacks, setSavingPacks] = useState(false);
  // /pricing?demo=1 shows the sample plans (read after hydration so server and client agree).
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    setDemo(new URLSearchParams(window.location.search).has("demo"));
  }, []);

  const fetchPlans = useServerFn(listPlans);
  const {
    data: realPlans,
    isLoading: loadingPlans,
    isError: plansError,
    isFetching: fetchingPlans,
    refetch: refetchPlans,
  } = useQuery({
    queryKey: ["plans"],
    initialData: loaderData?.plans,
    staleTime: 60_000,
    queryFn: async () => (await fetchPlans()) as FullPlan[],
  });

  const { data: mine } = useQuery({
    queryKey: ["my-plan-usage", user?.id ?? "anon"],
    queryFn: () => usageFn({}),
    enabled: !!user,
  });

  const plans = demo ? DEMO_PLANS : (realPlans ?? []);
  const showPlansError = !demo && plansError && !realPlans;
  const isLoading = !demo && loadingPlans;
  const isAdmin = !!(mine as any)?.is_admin;
  const packsVisible = settings.credit_packs_enabled || isAdmin;
  const lifetime = billing === "once";
  const yearly = billing === "yearly";

  const togglePacks = async () => {
    setSavingPacks(true);
    try {
      await saveSettings({ data: { credit_packs_enabled: !settings.credit_packs_enabled } });
      await qc.invalidateQueries({ queryKey: ["site-settings"] });
    } finally {
      setSavingPacks(false);
    }
  };

  const published = plans.filter((p) => p.published !== false);
  const live = published.filter(
    (p) => (p.billing_kind ?? "monthly") === (lifetime ? "lifetime" : "monthly"),
  );
  const hasPacks = packsVisible && published.some((p) => p.billing_kind === "lifetime");
  // The Uzyra plans in a row; Books Reader in its own card under them.
  const ladder = live.filter((p) => p.slug !== BOOKS_READER);
  const reader = live.find((p) => p.slug === BOOKS_READER);

  // The biggest yearly saving against a year of the plan's own periods, for the switch's note.
  const recurring = published.filter((p) => (p.billing_kind ?? "monthly") === "monthly");
  const yearlySave = Math.max(
    0,
    ...recurring
      .filter((p) => p.price_cents && p.yearly_cents)
      .map((p) =>
        Math.round((1 - p.yearly_cents / ((p.price_cents * 12) / planBillingMonths(p))) * 100),
      ),
  );
  const hasYearly = recurring.some((p) => (p.yearly_cents ?? 0) > 0);
  // Uzyra renews every month; the switch says "Monthly" once every paid plan does.
  const allMonthly = recurring
    .filter((p) => (p.price_cents ?? 0) > 0)
    .every((p) => planBillingMonths(p) === 1);

  const priceOf = (p: FullPlan) =>
    lifetime ? (p.once_cents ?? 0) : yearly ? (p.yearly_cents ?? 0) : (p.price_cents ?? 0);

  const buy = (p: FullPlan) => {
    if (demo) return; // sample plans are not for sale
    if (!user) {
      navigate({
        to: "/register",
        search: { next: `/checkout?plan=${p.slug}&billing=${billing}` } as any,
      });
      return;
    }
    navigate({ to: "/checkout", search: { plan: p.slug, billing } as any });
  };

  const switchOptions: { k: Billing; label: string; note?: string }[] = [
    { k: "three_months", label: allMonthly ? "Monthly" : "3 months" },
    ...(hasYearly
      ? [
          {
            k: "yearly" as const,
            label: "Yearly",
            note: yearlySave > 0 ? `Save ${yearlySave}%` : undefined,
          },
        ]
      : []),
    ...(hasPacks ? [{ k: "once" as const, label: "Pay once" }] : []),
  ];
  const compareHead = (where: "is-top" | "is-group") => (
    <div className={`pr-compare-head ${where}`} aria-hidden={where === "is-group" || undefined}>
      <span />
      {live.map((p) => (
        <span key={p.slug} className={p.highlight ? "is-best" : undefined}>
          {p.name}
        </span>
      ))}
    </div>
  );
  const tableColumns = {
    "--pr-cols": `minmax(0, 1.3fr) repeat(${Math.max(live.length, 1)}, minmax(0, 1fr))`,
  } as CSSProperties;

  // Each card's two figures also show as short bars against the biggest plan in the row, so the
  // plans can be compared at a glance.
  const minutesOf = (p: FullPlan) => (talks(p) ? Math.round((p.free_talk_seconds ?? 0) / 60) : 0);
  const mostMinutes = Math.max(1, ...ladder.map(minutesOf));
  const mostRequests = Math.max(
    1,
    ...ladder.map((p) => (p.max_groq_requests === null ? 0 : (p.max_groq_requests ?? 0))),
  );
  const share = (value: number, most: number) => Math.min(1, Math.max(0.04, value / most));
  const requestsShare = (p: FullPlan) =>
    p.max_groq_requests === null || p.max_groq_requests === undefined
      ? 1
      : share(p.max_groq_requests, mostRequests);

  return (
    <div className="pr-page min-h-screen" style={{ fontFamily: "var(--font-grotesk)" }}>
      <ProHeader variant="solid" />

      {/* The plans are written in English: they read left to right on the Arabic site too. */}
      <main dir="ltr" lang="en" className="pr-main">
        <header className="pr-hero">
          <h1 className="pr-title">Plans and pricing</h1>
          <p className="pr-lead">
            Every plan has every service. You pick how many minutes of calls a day and how many
            Emith requests a month. Paid monthly; cancel any time.
          </p>
          {switchOptions.length > 1 && (
            <div role="radiogroup" aria-label="Billing" className="pr-switch">
              {switchOptions.map((o) => (
                <button
                  key={o.k}
                  type="button"
                  role="radio"
                  aria-checked={billing === o.k}
                  onClick={() => setBilling(o.k)}
                >
                  {o.label}
                  {o.note && <span className="pr-switch-note">{o.note}</span>}
                </button>
              ))}
            </div>
          )}
          {lifetime && (
            <p className="pr-lead pr-lead-once">
              Yours for life. Use them at your own pace; when a pack runs out, buy it again and the
              credits add on top.
            </p>
          )}
        </header>

        {isLoading && (
          <div className="pr-grid" aria-busy="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="pr-card is-skeleton" style={{ "--i": i } as CSSProperties} />
            ))}
          </div>
        )}

        {showPlansError && (
          <div role="alert" className="pr-note">
            <p>We couldn’t load plans right now.</p>
            <button
              type="button"
              className="pr-cta pr-note-retry"
              disabled={fetchingPlans}
              onClick={() => void refetchPlans()}
            >
              {fetchingPlans ? "Loading plans…" : "Try again"}
            </button>
          </div>
        )}

        {!isLoading && !showPlansError && live.length === 0 && (
          <p className="pr-note pr-note-quiet">No plans are published yet.</p>
        )}

        {!isLoading && live.length > 0 && (
          <>
            <div
              className="pr-grid"
              style={{ "--n": Math.min(Math.max(ladder.length, 1), 5) } as CSSProperties}
            >
              {ladder.map((p, index) => {
                const priceCents = priceOf(p);
                const isMine = mine?.plan?.slug === p.slug;
                const best = !!p.highlight;
                const liveOffer = offerLive(p.offer_ends_at);
                const off =
                  lifetime || yearly || !liveOffer
                    ? 0
                    : discountPercent(p.compare_cents, p.price_cents);
                const calls = callTime(p);
                return (
                  <article
                    key={p.slug}
                    className={`pr-card${best ? " is-best" : ""}`}
                    style={{ "--i": index } as CSSProperties}
                  >
                    <OfferRibbon
                      label={p.ribbon_label}
                      color={p.ribbon_color}
                      endsAt={p.offer_ends_at}
                    />
                    <div className="pr-card-head">
                      <h2 className="pr-name">{p.name}</h2>
                      {isMine ? (
                        <span className="pr-pill is-mine">Your plan</span>
                      ) : best && !p.ribbon_label ? (
                        <span className="pr-pill is-popular">Popular</span>
                      ) : null}
                    </div>

                    <p className="pr-price">
                      <span className="pr-amount">{money(priceCents, p.currency)}</span>
                      <span className="pr-per">
                        {priceCents === 0
                          ? ""
                          : lifetime
                            ? "once"
                            : yearly
                              ? "/year"
                              : periodSuffix(p)}
                      </span>
                      {off > 0 && (
                        <s className="pr-was">{money(p.compare_cents ?? 0, p.currency)}</s>
                      )}
                    </p>
                    <p className="pr-tagline">{p.tagline}</p>

                    <dl className="pr-figs">
                      <div className="pr-fig">
                        <dt className="sr-only">Calls</dt>
                        <dd>
                          <b>{calls.value}</b>
                          <span>{calls.label}</span>
                          <i
                            className="pr-meter"
                            aria-hidden="true"
                            style={{ "--v": share(minutesOf(p), mostMinutes) } as CSSProperties}
                          />
                        </dd>
                      </div>
                      <div className="pr-fig">
                        <dt className="sr-only">Emith requests</dt>
                        <dd>
                          <b>{groqRequests(p)}</b>
                          <span>Emith requests a month</span>
                          <i
                            className="pr-meter"
                            aria-hidden="true"
                            style={{ "--v": requestsShare(p) } as CSSProperties}
                          />
                        </dd>
                      </div>
                    </dl>

                    {!lifetime && priceCents === 0 ? (
                      <Link to={user ? "/study" : "/register"} className="pr-cta">
                        {p.cta_label || "Start free"}
                      </Link>
                    ) : (
                      <button type="button" onClick={() => buy(p)} className="pr-cta">
                        {p.cta_label ||
                          (lifetime
                            ? isMine
                              ? `Top up ${p.name}`
                              : `Buy ${p.name}`
                            : `Get ${p.name}`)}
                      </button>
                    )}
                  </article>
                );
              })}
            </div>

            {/* What every plan has, said once under the row instead of in every card. */}
            <div className="pr-included">
              <p className="pr-included-title">Every plan includes</p>
              <ul>
                {INCLUDED.map((text) => (
                  <li key={text}>
                    <Check size={15} strokeWidth={2} aria-hidden />
                    {text}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}

        {!isLoading && reader && !lifetime && (
          <BooksReaderCard
            name={reader.name}
            price={money(reader.price_cents ?? 0, reader.currency)}
            per={periodSuffix(reader)}
            requests={groqRequests(reader)}
            tagline={reader.tagline}
            mine={mine?.plan?.slug === reader.slug}
            cta={reader.cta_label || `Get ${reader.name}`}
            onBuy={() => buy(reader)}
          />
        )}

        {!isLoading && live.length > 0 && (
          <section aria-label="Compare plans" className="pr-compare">
            <div className="pr-compare-scroll">
              <div className="pr-compare-table" style={tableColumns}>
                {/* The plans' names: on wide screens once, staying over the columns while the
                    page scrolls; on narrow ones (the table scrolls sideways) over each group. */}
                {compareHead("is-top")}
                {COMPARE.map((group) => (
                  <div key={group.title} className="pr-compare-group">
                    <h2 className="pr-compare-title">{group.title}</h2>
                    {compareHead("is-group")}
                    {group.rows.map((row) => (
                      <div key={row.label} className="pr-compare-row">
                        <span className="pr-compare-label">{row.label}</span>
                        {live.map((p) => {
                          const v = row.value(p);
                          return (
                            <span
                              key={p.slug}
                              className={`pr-compare-cell${p.highlight ? " is-best" : ""}`}
                            >
                              {v === true ? (
                                <Check size={16} strokeWidth={2} aria-label="Included" />
                              ) : v === "—" ? (
                                <span className="pr-dash" aria-label="Not included">
                                  —
                                </span>
                              ) : (
                                v
                              )}
                            </span>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        <section aria-labelledby="counting-title" className="pr-section">
          <h2 id="counting-title" className="pr-h2">
            How we count
          </h2>
          <p className="pr-sub">
            Two allowances, nothing else: minutes for calls, requests for written answers.
          </p>
          <div className="pr-count-grid">
            {COUNTING.map(({ icon: Icon, title, text, examples }) => (
              <article key={title} className="pr-box pr-count">
                <span className="pr-icon">
                  <Icon size={19} strokeWidth={1.75} aria-hidden />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
                <ul>
                  {examples.map((line) => (
                    <li key={line}>
                      <Check size={14} strokeWidth={2} aria-hidden />
                      {line}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="services-title" className="pr-section">
          <h2 id="services-title" className="pr-h2">
            What you can do with Uzyra
          </h2>
          <p className="pr-sub">
            Every plan has all of it. Bigger plans give more minutes and requests.
          </p>
          <ul className="pr-services">
            {SERVICES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="pr-box pr-service">
                <span className="pr-icon">
                  <Icon size={19} strokeWidth={1.75} aria-hidden />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="pr-section pr-faq">
          <div>
            <h2 className="pr-h2">Questions</h2>
            <p className="pr-sub">Plans, billing and where to find your allowance.</p>
          </div>
          <div className="pr-box pr-faq-list">
            {QUESTIONS.filter((item) => !item.packs || hasPacks).map((item) => (
              <details key={item.q} className="group">
                <summary>
                  {item.q}
                  <ChevronDown size={18} strokeWidth={1.75} aria-hidden />
                </summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        {isAdmin && (
          <section className="pr-box pr-strip">
            <div>
              <p className="pr-strip-kicker">Admin only</p>
              <p className="pr-strip-title">
                Credit packs:{" "}
                <span className={settings.credit_packs_enabled ? "is-on" : "is-off"}>
                  {settings.credit_packs_enabled ? "visible to everyone" : "hidden from students"}
                </span>
              </p>
              <p className="pr-strip-text">
                You always see the packs. This switch decides whether students can.
              </p>
            </div>
            <button
              type="button"
              onClick={togglePacks}
              disabled={savingPacks}
              className="pr-cta pr-strip-button"
            >
              {savingPacks
                ? "Saving…"
                : settings.credit_packs_enabled
                  ? "Hide for everyone"
                  : "Show to everyone"}
            </button>
          </section>
        )}

        {mine && (
          <section className="pr-box pr-strip pr-strip-mine">
            <div className="min-w-0">
              <h2 className="pr-strip-title">You are on {mine.plan?.name}</h2>
              <p className="pr-strip-text">
                Your balance, allowances and any offer countdown live on their own page.
              </p>
            </div>
            <Link to="/settings" search={{ section: "plan" }} className="pr-cta pr-strip-button">
              Open my plan
            </Link>
          </section>
        )}
      </main>
    </div>
  );
}
