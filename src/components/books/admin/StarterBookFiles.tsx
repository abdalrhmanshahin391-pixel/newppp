// «ملفات الكتب المجانية»: one press gives each of the starter shelf's 19 public-domain books its
// whole PDF. The files are served by the site (/starter-books, see src/lib/starter-book-files.ts);
// each goes up through the same upload as «ارفع ملف الكتاب», one after another. A book that already
// has a file, or that is not in the library, is left alone, so pressing again never doubles a file.
import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BookCheck, Loader2, X } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Book } from "@/lib/books";
import {
  ADMIN_LIBRARY_QUERY_KEY,
  attachBookPdf,
  LIBRARY_QUERY_KEY,
  UPLOAD_CANCELLED,
} from "@/lib/books-data";
import { starterFileUrl, starterRows } from "@/lib/starter-book-files";
import { Badge, GREY_TONE, muted, sectionTitle, WARN_TONE } from "./admin-ui";

type Outcome = "done" | "failed";

export function StarterBookFiles({ books }: { books: Book[] }) {
  const queryClient = useQueryClient();
  const rows = useMemo(() => starterRows(books), [books]);
  const [current, setCurrent] = useState<string | null>(null);
  const [share, setShare] = useState(0);
  const [outcome, setOutcome] = useState<Record<string, Outcome>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const stop = useRef<AbortController | null>(null);
  const working = current !== null;
  const todo = rows.filter((r) => r.state === "todo" && outcome[r.slug] !== "done");
  const ready = rows.filter((r) => r.state === "ready" || outcome[r.slug] === "done").length;

  // Closing the tab mid-upload would lose the book being sent: the browser asks first.
  useEffect(() => {
    if (!working) return;
    const ask = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [working]);

  async function addAll() {
    if (working || !todo.length) return;
    const controller = new AbortController();
    stop.current = controller;
    let added = 0;
    for (const row of todo) {
      if (controller.signal.aborted || !row.book) break;
      setCurrent(row.slug);
      setShare(0);
      try {
        const response = await fetch(starterFileUrl(row.slug), { signal: controller.signal });
        if (!response.ok) throw new Error("ما لقينا ملف الكتاب على الموقع.");
        const blob = await response.blob();
        const file = new File([blob], `${row.slug}.pdf`, { type: "application/pdf" });
        await attachBookPdf(row.book.id, file, setShare, controller.signal);
        added += 1;
        setOutcome((o) => ({ ...o, [row.slug]: "done" }));
      } catch (cause) {
        const text = cause instanceof Error ? cause.message : "";
        if (text === UPLOAD_CANCELLED || controller.signal.aborted) break;
        setOutcome((o) => ({ ...o, [row.slug]: "failed" }));
        setErrors((e) => ({ ...e, [row.slug]: text || "ما زبط الرفع." }));
      }
    }
    stop.current = null;
    setCurrent(null);
    void queryClient.invalidateQueries({ queryKey: LIBRARY_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: ADMIN_LIBRARY_QUERY_KEY });
    if (added) toast.success(`انضاف ملف ${added} ${added === 1 ? "كتاب" : "كتب"}.`);
  }

  const percent = Math.round(share * 100);
  return (
    <section className="space-y-4" aria-labelledby="starter-files-title">
      <div>
        <h2 id="starter-files-title" className={sectionTitle}>
          ملفات الكتب المجانية
        </h2>
        <p className={muted}>
          الكتب الكاملة لرفّ البداية (19 كتاب ملكية عامة من Standard Ebooks، 16 ميغا كلهم). كبسة
          وحدة بتضيف ملف كل كتاب ما إله ملف؛ اللي إله ملف بيضل زي ما هو. خلّي الصفحة مفتوحة لحد ما
          يخلص.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="bk-btn is-primary"
          disabled={working || !todo.length}
          onClick={() => void addAll()}
        >
          {working ? (
            <Loader2 size={17} className="animate-spin" aria-hidden="true" />
          ) : (
            <BookCheck size={17} aria-hidden="true" />
          )}
          {working
            ? `عم نرفع… ${percent}%`
            : todo.length
              ? `ارفع ملفات الكتب المجانية (${todo.length})`
              : "كل الكتب المجانية إلها ملفات"}
        </button>
        {working && (
          <button type="button" className="bk-btn" onClick={() => stop.current?.abort()}>
            <X size={17} aria-hidden="true" />
            إلغاء
          </button>
        )}
        <span className={muted} role="status">
          {ready} من {rows.length} جاهزين
        </span>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2" dir="ltr">
        {rows.map((row) => {
          const now = current === row.slug;
          const done = row.state === "ready" || outcome[row.slug] === "done";
          return (
            <li
              key={row.slug}
              className="flex items-center justify-between gap-3 rounded-xl bg-[var(--pp-grey)] px-3 py-2 text-[14px]"
            >
              <span className="min-w-0 truncate">{row.title}</span>
              {now ? (
                <Badge tone={GREY_TONE}>{percent}%</Badge>
              ) : done ? (
                <Badge tone="bg-[#121117] text-white">جاهز</Badge>
              ) : outcome[row.slug] === "failed" ? (
                <span title={errors[row.slug]}>
                  <Badge tone={WARN_TONE}>ما زبط</Badge>
                </span>
              ) : row.state === "missing" ? (
                <Badge tone={GREY_TONE}>مش بالمكتبة</Badge>
              ) : (
                <Badge tone={GREY_TONE}>بدون ملف</Badge>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
