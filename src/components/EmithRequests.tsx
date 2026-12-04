import { Link } from "@tanstack/react-router";
import { useGroqRequests } from "@/hooks/useGroqRequests";
import { useEmithPack } from "@/hooks/useEmithPack";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import { boughtLeft, groqRequestLevel } from "@/lib/groq-requests";
import { packPrice } from "@/lib/emith-packs";

/**
 * Emith requests left this month (written answers: books, exercises, games, the board; a board in
 * a call takes 5), and the bought ones (top-ups) under them. At a fifth left it warns and offers a
 * top-up; used up, it says when they come back and offers the top-up again.
 */
export function EmithRequests() {
  const requests = useGroqRequests();
  const { pack } = useEmithPack();
  const ar = useUiLanguage() === "ar";
  const status = requests.data;
  const number = (n: number) => n.toLocaleString(ar ? "ar-JO" : "en-US");
  const capped = !!status && !status.unlimited && status.limit !== null && status.left !== null;
  const level = groqRequestLevel(status);
  const bought = boughtLeft(status);
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--pp-grey)] px-3 py-2 text-sm"
      aria-label={ar ? "طلبات Emith" : "Emith requests"}
    >
      <span>{ar ? "طلبات Emith" : "Emith requests"}</span>
      <span dir="auto" className="tabular-nums font-semibold">
        {requests.isError
          ? ar
            ? "غير متاحة هلأ"
            : "Unavailable"
          : !status
            ? "…"
            : status.unlimited || status.limit === null
              ? "∞"
              : ar
                ? `${number(status.left ?? 0)} من ${number(status.limit)}`
                : `${number(status.left ?? 0)} of ${number(status.limit)}`}
      </span>
      {capped && status.limit! > 0 && (
        <span
          className="block h-1.5 w-full overflow-hidden rounded-full bg-white"
          role="progressbar"
          aria-label={ar ? "طلبات Emith الباقية" : "Emith requests left"}
          aria-valuemin={0}
          aria-valuemax={status.limit!}
          aria-valuenow={status.left!}
        >
          <span
            className="block h-full rounded-full"
            style={{
              width: `${Math.max(0, Math.min(100, (status.left! / status.limit!) * 100))}%`,
              background: level === "ok" ? "var(--pp-ink, #121117)" : "#b42318",
            }}
          />
        </span>
      )}
      {capped && bought > 0 && (
        <small dir="auto" className="w-full font-semibold">
          {ar ? `+ ${number(bought)} مشحونة` : `+ ${number(bought)} from top-ups`}
        </small>
      )}
      {status && !status.unlimited && (
        <small className="w-full text-[var(--pp-muted)]">
          {ar ? "حتى 15 طلب بالدقيقة و250 بالساعة." : "Up to 15 a minute and 250 an hour."}
        </small>
      )}
      {capped && level === "low" && (
        <small className="w-full font-semibold text-[#b42318]">
          {ar ? "قرّبت تخلص طلباتك." : "You're running low."}
        </small>
      )}
      {capped && status.resetsAt && (
        <small className="w-full text-[var(--pp-muted)]">
          {level === "out"
            ? ar
              ? "خلصت طلبات هالشهر. بترجع"
              : "This month's requests are used up. Back on"
            : ar
              ? "بتتجدد"
              : "Renews"}{" "}
          {new Date(status.resetsAt).toLocaleDateString(ar ? "ar" : "en", {
            day: "numeric",
            month: "short",
          })}
        </small>
      )}
      {capped && level !== "ok" && pack && (
        <Link
          to="/checkout"
          search={{ pack: pack.slug } as never}
          className="mt-1 inline-flex min-h-9 w-full items-center justify-center rounded-full bg-[var(--pp-ink,#121117)] px-3 text-[13px] font-semibold text-white transition-colors hover:bg-black"
        >
          {ar ? (
            <>
              اشحن {pack.requests} طلب بـ<bdi dir="ltr">{packPrice(pack)}</bdi>
            </>
          ) : (
            `Top up ${pack.requests} for ${packPrice(pack)}`
          )}
        </Link>
      )}
    </div>
  );
}
