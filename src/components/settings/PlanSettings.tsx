import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import {
  subscriptionLabel,
  settingsDate,
  settingsText as t,
  SETTINGS_METERS,
  settingsAllowance,
  type SettingsLang,
} from "@/lib/settings";

import type { SettingsData } from "./settings-data";
import { useVoiceTime } from "@/hooks/useVoiceTime";
import { useGroqRequests } from "@/hooks/useGroqRequests";
import { useEmithPack } from "@/hooks/useEmithPack";
import { boughtLeft, groqRequestLevel } from "@/lib/groq-requests";
import { isPaidPlan, packPrice } from "@/lib/emith-packs";
import { voiceTimeLabel } from "@/lib/free-talk-time";
import { SettingsFailure, SettingsLoading, SettingsNotice, SettingsRow } from "./SettingsControls";

export function PlanSettings({
  lang,
  query,
  subscription,
}: {
  lang: SettingsLang;
  query: SettingsData["plan"];
  subscription: SettingsData["subscription"];
}) {
  const site = useSiteSettings();
  const data = query.data;
  if (!data && query.isError)
    return <SettingsFailure lang={lang} onRetry={() => void query.refetch()} />;
  if (!data) return <SettingsLoading lang={lang} />;
  if (!data.plan) return <SettingsFailure lang={lang} onRetry={() => void query.refetch()} />;
  const plan = data.plan;
  const renewal = settingsDate(subscription.data?.current_period_end, lang);
  const expires = settingsDate(data.offer_expires_at, lang);
  const offerActive = !!expires && Date.parse(data.offer_expires_at!) > Date.now();
  return (
    <>
      <div className="settings-plan-summary">
        <span className="settings-hint">{t(lang, "Your current plan", "خطتك الحالية")}</span>
        <h3>{plan.name}</h3>
        <Link to="/pricing" className="settings-button settings-button-secondary">
          {t(lang, "Explore plans & packs", "استعراض الخطط والباقات")}
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </div>
      {subscription.isError ? (
        <SettingsFailure lang={lang} onRetry={() => void subscription.refetch()} />
      ) : subscription.isPending ? (
        <SettingsLoading lang={lang} />
      ) : (
        <>
          <SettingsRow label={t(lang, "Subscription", "حالة الاشتراك")}>
            <span className="settings-tag">{subscriptionLabel(subscription.data, lang)}</span>
          </SettingsRow>
          <SettingsRow
            label={
              subscription.data?.status === "canceled" || subscription.data?.status === "paused"
                ? t(lang, "Billing period ends", "نهاية فترة الاشتراك")
                : subscription.data?.cancel_at_period_end
                  ? t(lang, "Access until", "الوصول متاح حتى")
                  : t(lang, "Next renewal", "التجديد القادم")
            }
          >
            <p>
              {renewal ??
                (plan.price_cents === 0
                  ? t(lang, "Free plan · no renewal", "خطة مجانية · بدون تجديد")
                  : plan.billing_kind === "lifetime"
                    ? t(lang, "One-time purchase", "شراء لمرة واحدة")
                    : t(lang, "Date not available", "التاريخ غير متاح"))}
            </p>
          </SettingsRow>
        </>
      )}
      <EmithTopUpRow lang={lang} paid={isPaidPlan(plan)} />
      <SettingsRow label={t(lang, "Included features", "مزايا الخطة")}>
        <ul className="settings-feature-list">
          {[
            [plan.rich_cards, "Rich flashcards", "بطاقات متقدمة"],
            [plan.feature_lecture_qgen, "Lecture questions", "أسئلة المحاضرات"],
            [plan.feature_archive_qgen, "Archive questions", "أسئلة الأرشيف"],
            [plan.feature_all_in_one, "All-in-One", "الكل في واحد"],
            [plan.todo_full, "Full task management", "إدارة المهام الكاملة"],
          ]
            .filter(([enabled]) => enabled)
            .map(([, en, ar]) => (
              <li key={String(en)}>{t(lang, String(en), String(ar))}</li>
            ))}
        </ul>
        <Link to="/settings" search={{ section: "usage" }} className="settings-text-link">
          {t(lang, "See your allowances", "عرض رصيد الخدمات")}
        </Link>
      </SettingsRow>
      {data.offer_name && (
        <SettingsRow label={t(lang, "Your offer", "العرض على حسابك")}>
          <p dir="auto">{data.offer_name}</p>
          <p className="settings-hint">
            {offerActive
              ? t(lang, `Available until ${expires}`, `متاح حتى ${expires}`)
              : expires
                ? t(lang, "This offer has ended.", "انتهت مدة هذا العرض.")
                : t(lang, "Expiry date not available.", "تاريخ الانتهاء غير متاح.")}
          </p>
          {site.offers_page_enabled && (
            <Link to="/offers" className="settings-text-link">
              {t(lang, "View offers", "عرض العروض")}
            </Link>
          )}
        </SettingsRow>
      )}
      <SettingsRow
        label={t(lang, "Payment & renewal", "الدفع والتجديد")}
        hint={t(
          lang,
          "Manage payment methods and automatic renewal in Billing.",
          "إدارة وسائل الدفع والتجديد التلقائي من قسم الدفع.",
        )}
      >
        <Link to="/settings" search={{ section: "billing" }} className="settings-text-link">
          {t(lang, "Open billing", "فتح الدفع والفواتير")}
        </Link>
      </SettingsRow>
    </>
  );
}
export function UsageSettings({
  lang,
  query,
}: {
  lang: SettingsLang;
  query: SettingsData["plan"];
}) {
  const data = query.data;
  if (!data && query.isError)
    return <SettingsFailure lang={lang} onRetry={() => void query.refetch()} />;
  if (!data) return <SettingsLoading lang={lang} />;
  const format = (number: number) =>
    new Intl.NumberFormat(lang === "ar" ? "ar-JO" : "en-GB", { maximumFractionDigits: 0 }).format(
      number,
    );
  if (!data.plan || !data.usage)
    return <SettingsFailure lang={lang} onRetry={() => void query.refetch()} />;
  return (
    <>
      <p className="settings-section-note">
        {t(
          lang,
          "These are your account’s current allowances, including additional packs. They are not a billing statement.",
          "هذه حدود الخدمات الفعلية على حسابك، وتشمل رصيد الباقات الإضافية.",
        )}
      </p>
      {query.isError && (
        <SettingsNotice kind="error">
          {t(
            lang,
            "Couldn’t refresh. Your last loaded balance is shown.",
            "تعذّر التحديث. المعروض هو آخر رصيد تم تحميله.",
          )}
        </SettingsNotice>
      )}
      <div className="settings-usage-list">
        <PlanAllowances lang={lang} format={format} />
        {SETTINGS_METERS.map((meter) => {
          const balance = settingsAllowance(data, meter);
          return (
            <div key={meter.key} className="settings-usage-row">
              <div className="settings-usage-heading">
                <h3>{t(lang, meter.en, meter.ar)}</h3>
                <span>
                  {balance.total === null
                    ? t(lang, "Unlimited", "غير محدود")
                    : balance.total === undefined
                      ? t(lang, "Not available", "غير متاح")
                      : t(
                          lang,
                          `${format(balance.left!)} remaining`,
                          `${format(balance.left!)} متبقي`,
                        )}
                </span>
              </div>
              {balance.total !== null && balance.total !== undefined && balance.total > 0 && (
                <div
                  className="settings-meter"
                  role="progressbar"
                  aria-label={t(lang, meter.en, meter.ar)}
                  aria-valuemin={0}
                  aria-valuemax={balance.total}
                  aria-valuenow={Math.min(balance.used, balance.total)}
                  aria-valuetext={t(
                    lang,
                    `${format(balance.used)} used of ${format(balance.total)}`,
                    `${format(balance.used)} مستخدم من ${format(balance.total)}`,
                  )}
                >
                  <span style={{ width: `${balance.percent}%` }} />
                </div>
              )}
              <p className="settings-hint">
                {t(lang, `${format(balance.used)} used`, `${format(balance.used)} مستخدم`)}
                {balance.total !== null &&
                  balance.total !== undefined &&
                  ` · ${t(lang, `${format(balance.total)} total`, `${format(balance.total)} إجمالي`)}`}
                {balance.extra > 0 &&
                  ` · ${t(lang, `${format(balance.extra)} from extra packs`, `${format(balance.extra)} من الباقات الإضافية`)}`}
              </p>
            </div>
          );
        })}
      </div>
      <div className="settings-actions">
        <button
          type="button"
          className="settings-button settings-button-secondary"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          {query.isFetching
            ? t(lang, "Refreshing…", "جاري التحديث…")
            : t(lang, "Refresh balance", "تحديث الرصيد")}
        </button>
        <Link to="/pricing" className="settings-text-link">
          {t(lang, "Explore extra packs", "استعراض الباقات الإضافية")}
        </Link>
      </div>
    </>
  );
}

/**
 * The plan's two allowances, as of this page load: call time (calls and the whiteboard's voice)
 * and this month's Emith requests (written answers).
 */
function PlanAllowances({
  lang,
  format,
}: {
  lang: SettingsLang;
  format: (number: number) => string;
}) {
  const voice = useVoiceTime();
  const requests = useGroqRequests();
  const r = requests.data;
  const capped = !!r && !r.unlimited && r.limit !== null && r.left !== null;
  const noTime = !!voice.data && !voice.data.unlimited && !voice.data.limitSeconds;
  return (
    <>
      <div className="settings-usage-row">
        <div className="settings-usage-heading">
          <h3>{t(lang, "Call time", "وقت المكالمات")}</h3>
          <span dir="ltr">
            {voice.isError
              ? t(lang, "Not available", "غير متاح")
              : voice.seconds === undefined
                ? "…"
                : noTime
                  ? t(lang, "Not in your plan", "مش ضمن خطتك")
                  : voiceTimeLabel(voice.seconds)}
          </span>
        </div>
        <p className="settings-hint">
          {t(
            lang,
            "Calls and the whiteboard's voice share this time.",
            "المكالمات وصوت السبورة بياخدوا من نفس الوقت.",
          )}
          {voice.data?.resetsAt &&
            !noTime &&
            ` · ${t(lang, "Renews", "يتجدد")} ${settingsDate(voice.data.resetsAt, lang)}`}
        </p>
      </div>
      <div className="settings-usage-row">
        <div className="settings-usage-heading">
          <h3>{t(lang, "Emith requests", "طلبات Emith")}</h3>
          <span>
            {requests.isError
              ? t(lang, "Not available", "غير متاح")
              : !r
                ? "…"
                : !capped
                  ? t(lang, "Unlimited", "غير محدود")
                  : t(lang, `${format(r.left!)} remaining`, `${format(r.left!)} متبقي`)}
          </span>
        </div>
        {capped && r.limit! > 0 && (
          <div
            className="settings-meter"
            role="progressbar"
            aria-label={t(lang, "Emith requests", "طلبات Emith")}
            aria-valuemin={0}
            aria-valuemax={r.limit!}
            aria-valuenow={Math.min(r.used ?? 0, r.limit!)}
          >
            <span
              style={{ width: `${Math.min(100, ((r.used ?? 0) / Math.max(1, r.limit!)) * 100)}%` }}
            />
          </div>
        )}
        {capped && (
          <p className="settings-hint">
            {t(lang, `${format(r.used ?? 0)} used`, `${format(r.used ?? 0)} مستخدم`)} ·{" "}
            {t(lang, `${format(r.limit!)} a month`, `${format(r.limit!)} بالشهر`)}
            {boughtLeft(r) > 0 &&
              ` · ${t(lang, `${format(boughtLeft(r))} from top-ups`, `${format(boughtLeft(r))} مشحونة`)}`}
            {r.resetsAt && ` · ${t(lang, "Renews", "بتتجدد")} ${settingsDate(r.resetsAt, lang)}`}
          </p>
        )}
      </div>
    </>
  );
}

/**
 * Emith top-ups on the plan page: what is left (the month's and bought ones), a warning at a fifth
 * left, and the button. Top-ups are for subscribers; a free plan is pointed to the plans. Hidden for
 * unlimited accounts and while no top-up is on sale.
 */
function EmithTopUpRow({ lang, paid }: { lang: SettingsLang; paid: boolean }) {
  const requests = useGroqRequests();
  const { pack } = useEmithPack();
  const r = requests.data;
  if (!pack || !r || r.unlimited || r.limit === null || r.left === null) return null;
  const format = (n: number) => n.toLocaleString(lang === "ar" ? "ar-JO" : "en-US");
  const price = packPrice(pack);
  const level = groqRequestLevel(r);
  const bought = boughtLeft(r);
  return (
    <SettingsRow
      label={t(lang, "Emith top-up", "شحن طلبات Emith")}
      hint={t(
        lang,
        `${format(pack.requests)} Emith requests for ${price}, used after your monthly ones. They don't expire while you're subscribed.`,
        `${format(pack.requests)} طلب Emith بـ${price}، بتنصرف بعد طلبات الشهر وما بتنتهي طول ما اشتراكك شغال.`,
      )}
    >
      <p>
        {t(lang, `${format(r.left)} left this month`, `${format(r.left)} باقية هالشهر`)}
        {bought > 0 &&
          ` · ${t(lang, `${format(bought)} from top-ups`, `${format(bought)} مشحونة`)}`}
      </p>
      {level !== "ok" && (
        <p className="settings-hint settings-danger-text">
          {level === "out"
            ? t(lang, "Your Emith requests are used up.", "خلصت طلبات Emith تبعتك.")
            : t(lang, "You're running low on Emith requests.", "قرّبت تخلص طلبات Emith تبعتك.")}
        </p>
      )}
      {paid ? (
        <Link
          to="/checkout"
          search={{ pack: pack.slug } as never}
          className="settings-button settings-button-primary settings-top-up"
        >
          {lang === "ar" ? (
            <>
              اشحن {pack.requests} طلب بـ<bdi dir="ltr">{price}</bdi>
            </>
          ) : (
            `Top up ${pack.requests} for ${price}`
          )}
        </Link>
      ) : (
        <p className="settings-hint">
          {t(lang, "Top-ups are for subscribers. ", "الشحن للمشتركين بس. ")}
          <Link to="/pricing" className="settings-text-link">
            {t(lang, "See the plans", "شوف الخطط")}
          </Link>
        </p>
      )}
    </SettingsRow>
  );
}
