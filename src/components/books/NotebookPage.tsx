// «دفتري» for every book: the reader's highlights and notes, each book with its own, the book they
// touched last first. A row opens its book at its page. Library books' come from the reader's
// account; their own private books' from this device (where they are kept).
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, NotebookPen } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { useUiLanguage } from "@/components/language/useUiLanguage";
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_NAMES,
  inBookOrder,
  type Highlight,
  type HighlightColor,
} from "@/lib/book-highlights";
import { deviceNotebook, fetchNotebook } from "@/lib/book-highlights-data";
import { coverUrl } from "@/lib/books-data";
import { loadMyBooks, MY_BOOKS_QUERY_KEY } from "@/lib/user-books-data";
import "./reader/book-reader.css";

type Group = {
  key: string;
  bookId: string;
  title: string;
  author: string | null;
  cover: string | null;
  /** A reader's own private book (opened from /books/mine). */
  mine: boolean;
  list: Highlight[];
  last: string;
};

type Filter = "all" | "notes" | HighlightColor;

export function NotebookPage({ enabled }: { enabled: boolean }) {
  const ui = useUiLanguage();
  const t = (en: string, ar: string) => (ui === "ar" ? ar : en);
  const library = useQuery({
    queryKey: ["book-notebook"],
    queryFn: () => fetchNotebook(),
    enabled,
    staleTime: 30_000,
  });
  const mine = useQuery({
    queryKey: MY_BOOKS_QUERY_KEY,
    queryFn: loadMyBooks,
    enabled,
    staleTime: 30_000,
  });
  const [filter, setFilter] = useState<Filter>("all");

  const groups = useMemo<Group[]>(() => {
    const out = new Map<string, Group>();
    for (const h of library.data ?? []) {
      const key = `l:${h.bookId}`;
      const group = out.get(key) ?? {
        key,
        bookId: h.bookId,
        title: h.book?.title ?? "",
        author: h.book?.author ?? null,
        cover: coverUrl(h.book?.coverPath ?? null),
        mine: false,
        list: [],
        last: "",
      };
      group.list.push(h);
      if (h.updatedAt > group.last) group.last = h.updatedAt;
      out.set(key, group);
    }
    const own = mine.data ?? [];
    const onDevice = deviceNotebook(own.map((b) => b.id));
    for (const book of own) {
      const list = onDevice.get(book.id);
      if (!list) continue;
      out.set(`m:${book.id}`, {
        key: `m:${book.id}`,
        bookId: book.id,
        title: book.title,
        author: null,
        cover: null,
        mine: true,
        list,
        last: list.reduce((at, h) => (h.updatedAt > at ? h.updatedAt : at), ""),
      });
    }
    return [...out.values()]
      .map((g) => ({ ...g, list: inBookOrder(g.list) }))
      .sort((a, b) => (a.last < b.last ? 1 : -1));
  }, [library.data, mine.data]);

  const all = groups.flatMap((g) => g.list);
  const notes = all.filter((h) => h.note).length;
  const shown = groups
    .map((g) => ({
      ...g,
      list: g.list.filter((h) =>
        filter === "all" ? true : filter === "notes" ? Boolean(h.note) : h.color === filter,
      ),
    }))
    .filter((g) => g.list.length);
  const loading = enabled && (library.isPending || mine.isPending);

  return (
    <div className="edith-premium min-h-screen bg-white text-[var(--pp-ink)]">
      <SiteHeader />
      <main className="nbp" dir={ui === "ar" ? "rtl" : "ltr"}>
        <header className="nbp-head">
          <p className="nbp-kicker">{t("Notebook", "دفتري")}</p>
          <h1 className="nbp-title">{t("Your highlights and notes", "تظليلاتك وملاحظاتك")}</h1>
          {all.length > 0 && (
            <p className="nbp-count">
              {t(
                `${all.length} highlights · ${notes} notes · ${groups.length} ${groups.length === 1 ? "book" : "books"}`,
                `${all.length} تظليل · ${notes} ملاحظة · ${groups.length} ${groups.length === 1 ? "كتاب" : "كتب"}`,
              )}
            </p>
          )}
        </header>

        {all.length > 0 && (
          <div className="nbp-filters" role="toolbar" aria-label={t("Show", "اعرض")}>
            <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
              {t("All", "الكل")}
            </button>
            <button
              type="button"
              aria-pressed={filter === "notes"}
              onClick={() => setFilter("notes")}
            >
              {t("With a note", "مع ملاحظة")}
            </button>
            <span className="nbp-sep" aria-hidden="true" />
            {HIGHLIGHT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className="nbp-dot"
                data-color={c}
                aria-pressed={filter === c}
                aria-label={HIGHLIGHT_COLOR_NAMES[c]}
                title={HIGHLIGHT_COLOR_NAMES[c]}
                onClick={() => setFilter(filter === c ? "all" : c)}
              />
            ))}
          </div>
        )}

        {loading ? (
          <div className="nbp-loading" aria-busy="true" aria-label={t("Loading", "جاري التحميل")}>
            <span />
            <span />
            <span />
          </div>
        ) : library.data === null ? (
          <p className="nbp-empty-text">
            {t(
              "The notebook works after the database update.",
              "دفتري بيشتغل بعد تحديث قاعدة البيانات.",
            )}
          </p>
        ) : library.isError ? (
          <p className="nbp-empty-text">
            {t("Could not load your notebook.", "ما قدرت أفتح دفترك. تأكد من النت وجرّب كمان مرة.")}
          </p>
        ) : !all.length ? (
          <div className="nbp-empty">
            <NotebookPen size={28} aria-hidden="true" />
            <p>
              {t(
                "Nothing highlighted yet. Open a book, select a sentence, tap the circle and choose «Highlight».",
                "لسا ما ظلّلت إشي. افتح كتاب، حدّد جملة، اكبس على الدائرة واختار «ظلّل».",
              )}
            </p>
            <Link to="/books" className="nbp-go">
              <BookOpen size={16} aria-hidden="true" />
              {t("Go to the library", "روح للمكتبة")}
            </Link>
          </div>
        ) : !shown.length ? (
          <p className="nbp-empty-text">{t("Nothing here.", "ما في إشي هون.")}</p>
        ) : (
          shown.map((g) => (
            <section key={g.key} className="nbp-book" aria-label={g.title}>
              <div className="nbp-book-head">
                <span className="nbp-cover" aria-hidden="true">
                  {g.cover ? <img src={g.cover} alt="" loading="lazy" /> : <BookOpen size={16} />}
                </span>
                <div className="nbp-book-name">
                  <h2 dir="auto">{g.title}</h2>
                  <p dir="auto">
                    {g.mine ? t("Your book · on this device", "كتابك · على هالجهاز") : g.author}
                  </p>
                </div>
                <span className="nbp-book-count">{g.list.length}</span>
              </div>
              <ol className="bkr-nb nbp-list">
                {g.list.map((h) => (
                  <li key={h.id} className="bkr-nb-row" data-color={h.color}>
                    {g.mine ? (
                      <Link
                        to="/books/mine/$bookId"
                        params={{ bookId: g.bookId }}
                        search={{ page: h.page }}
                        data-row=""
                      >
                        <Row h={h} />
                      </Link>
                    ) : (
                      <Link
                        to="/books/$bookId/read"
                        params={{ bookId: g.bookId }}
                        search={{ page: h.page }}
                        data-row=""
                      >
                        <Row h={h} />
                      </Link>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          ))
        )}
      </main>
    </div>
  );
}

function Row({ h }: { h: Highlight }) {
  return (
    <>
      <span className="bkr-nb-bar" aria-hidden="true" />
      <span className="bkr-nb-text">
        <span className="bkr-nb-quote" dir="auto">
          {h.quote}
        </span>
        {h.note && (
          <span className="bkr-nb-note" dir="auto">
            {h.note}
          </span>
        )}
      </span>
      <span className="bkr-nb-page">ص {h.page}</span>
    </>
  );
}
