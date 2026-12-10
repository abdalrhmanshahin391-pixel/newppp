// One book page: its picture, and over it the page's words in see-through text, each piece where
// it sits on the picture, so the reader selects real text (the way pdf.js lays its text layer).
//
// Turning is instant: the sheet takes the new page's size and main colour at once (from the
// manifest), slides in 24 px (220 ms), and shows a blurred preview of the real page (a ~25-byte
// ThumbHash, on books prepared with sizes) or its real line layout as faint "ghost text", until
// the picture is decoded; then the picture fades in (200 ms). Pages beside the one being read are
// decoded ahead, so they appear sharp straight away. A spinner shows only after a second. Zooming
// keeps the picture on screen while the bigger size arrives.
//
// Sizes are parts of the page box (container units), so zooming or turning the tablet needs no
// work. Each piece is stretched to the width of its words on the picture, measured once per page
// with the browser's own layout (so Safari and Chrome both line up).
import { forwardRef, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Loader2, RotateCcw, StickyNote } from "lucide-react";
import type { PageView, PageWords } from "@/lib/book-reader-data";
import { thumbHashToDataURL } from "thumbhash";
import { decodePicture, readyPicture } from "@/lib/book-pictures";
import { SETTLE_MS, base64ToBytes } from "@/lib/books-reader";
import type { HighlightColor } from "@/lib/book-highlights";
import type { ArabicBlock } from "@/lib/book-page-translation";
import { layerRange } from "./highlight-layer";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
/** Ghost text draws at most this many line pieces (a dense page has thousands). */
const GHOST_MAX = 700;

/** One line of a highlight, in parts (percent) of the page box. */
type Band = {
  key: string;
  color: HighlightColor;
  left: number;
  top: number;
  width: number;
  height: number;
};

/**
 * A range's boxes as one box per line: the pieces of a line (pdf.js splits lines into several, and
 * a piece's own element box can come with its text's) join into one band, gaps between words too.
 */
function lineBoxes(
  rects: DOMRect[],
): { left: number; top: number; width: number; height: number }[] {
  const boxes = rects
    .filter((r) => r.width > 0.5 && r.height > 0.5)
    .sort((a, b) => a.top - b.top || a.left - b.left);
  const lines: { left: number; top: number; right: number; bottom: number }[] = [];
  for (const r of boxes) {
    const line = lines.find((l) => {
      const overlap = Math.min(l.bottom, r.bottom) - Math.max(l.top, r.top);
      return overlap > Math.min(l.bottom - l.top, r.height) * 0.5;
    });
    if (line) {
      line.left = Math.min(line.left, r.left);
      line.right = Math.max(line.right, r.right);
      line.top = Math.min(line.top, r.top);
      line.bottom = Math.max(line.bottom, r.bottom);
    } else lines.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  }
  return lines.map((l) => ({
    left: l.left,
    top: l.top,
    width: l.right - l.left,
    height: l.bottom - l.top,
  }));
}

/** «ترجم الصفحة»: the page in Arabic, being translated or ready. */
export type PageArabic = { status: "loading" } | { status: "ready"; blocks: ArabicBlock[] };

/** Font sizes tried for the Arabic page (parts of the page width), largest first, until it fits. */
const ARABIC_SIZES = [3.2, 3, 2.8, 2.6, 2.45, 2.3, 2.15, 2, 1.9];

/** A highlight on this page, placed in its layer text (see src/lib/book-highlights.ts). */
export type PageMark = {
  id: string;
  start: number;
  end: number;
  color: HighlightColor;
  note: string | null;
};

export const BookPageView = forwardRef<
  HTMLDivElement,
  {
    view: PageView | null;
    /** The words of this page, once read (null before). */
    words: PageWords | null;
    /** The page's shape while its info loads (from the previous page). */
    ratio: number;
    width: number;
    /** +1: the new page comes from the right; -1: from the left; 0: no slide. */
    motion: number;
    /** Changes on every turn (the slide plays again). */
    turn: number;
    /** Flipping fast: fetch the picture only once the reader stays on this page. */
    settle: boolean;
    failed: string;
    onRetry: () => void;
    /** Words a search found on this page, marked until the page changes (or null). */
    found?: string[] | null;
    /** The reader's highlights on this page. */
    marks?: readonly PageMark[];
    /** A highlight's note mark was tapped. */
    onMark?: (id: string) => void;
    /** The page's outer side, where note marks sit (the book's reading direction decides). */
    marksSide?: "left" | "right";
    /** The page in Arabic, shown over the printed one (null: the printed page). */
    arabic?: PageArabic | null;
  }
>(function BookPageView(
  {
    view,
    words,
    ratio,
    width,
    motion,
    turn,
    settle,
    failed,
    onRetry,
    found,
    marks,
    onMark,
    marksSide = "right",
    arabic = null,
  },
  textRef,
) {
  const box = useRef<HTMLDivElement | null>(null);
  const layer = useRef<HTMLDivElement | null>(null);
  const url = view?.url ?? "";
  const path = view?.imagePath ?? "";
  const pageRatio = view ? view.height / view.width : ratio;
  const height = width * pageRatio;

  // ---- the picture: shown once decoded --------------------------------------------------------
  const [sharp, setSharp] = useState<{
    path: string;
    src: string;
    page: number;
    fade: boolean;
  } | null>(null);
  const [pictureFailed, setPictureFailed] = useState(false);
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Read when the page changes (a later change of "flipping" must not reload the picture).
  const settleRef = useRef(settle);
  settleRef.current = settle;
  useEffect(() => {
    setPictureFailed(false);
    setSlow(false);
    if (!url || !view) return;
    const pageNumber = view.page;
    const ready = readyPicture(path);
    if (ready) {
      setSharp({ path, src: ready, page: pageNumber, fade: false });
      return;
    }
    let alive = true;
    // While flipping fast, a page is fetched only once the reader stays on it.
    const timer = window.setTimeout(
      () => {
        decodePicture(path, url, "high").then(
          (src) => {
            if (!alive) return;
            // A bigger size of the page already shown replaces it without a fade.
            setSharp((was) => ({ path, src, page: pageNumber, fade: was?.page !== pageNumber }));
          },
          () => {
            if (!alive) return;
            // One quiet retry after 1.5 s, then a small "try again".
            if (attempt === 0) window.setTimeout(() => alive && setAttempt(1), 1500);
            else setPictureFailed(true);
          },
        );
      },
      settleRef.current ? SETTLE_MS : 0,
    );
    const spinner = window.setTimeout(() => alive && setSlow(true), 1000);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.clearTimeout(spinner);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, attempt]);
  const ready = Boolean(path && sharp?.path === path);
  // The page's own picture in another size (zooming): it stays until the new size is in.
  const sameLeaf = Boolean(!ready && sharp && view && sharp.page === view.page);
  const shown = ready || sameLeaf;
  const preview = useMemo(() => {
    if (!view?.thumbhash) return null;
    try {
      return thumbHashToDataURL(base64ToBytes(view.thumbhash));
    } catch {
      return null;
    }
  }, [view?.thumbhash]);

  // ---- the slide on every turn --------------------------------------------------------------
  useEffect(() => {
    const el = box.current;
    if (!el || !motion || !el.animate) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const animation = reduce
      ? el.animate([{ opacity: 0.6 }, { opacity: 1 }], { duration: 120, easing: "ease-out" })
      : el.animate(
          [
            { transform: `translateX(${24 * motion}px)`, opacity: 0.5 },
            { transform: "translateX(0)", opacity: 1 },
          ],
          { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
        );
    return () => animation.cancel();
    // Plays on each turn only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn]);

  // ---- the words ----------------------------------------------------------------------------
  const mine = words && view && words.page === view.page ? words : null;
  const pieces = useMemo(
    () =>
      mine
        ? mine.runs.map(([text, left, top, w, h], index) => ({ key: index, text, left, top, w, h }))
        : [],
    [mine],
  );

  // Each piece's natural width at this size, then the stretch that makes it cover its words. The
  // stretch does not change with zoom (the font grows with the page), so this runs once per page.
  useIsoLayoutEffect(() => {
    const el = layer.current;
    if (!el || !pieces.length || !width) return;
    const spans = Array.from(el.children).filter(
      (child): child is HTMLSpanElement => child.tagName === "SPAN",
    );
    for (const span of spans) span.style.transform = "";
    const boxWidth = el.getBoundingClientRect().width;
    const natural = spans.map((span) => span.getBoundingClientRect().width);
    spans.forEach((span, index) => {
      const target = (pieces[index]?.w ?? 0) * boxWidth;
      const stretch = natural[index] > 0 && target > 0 ? target / natural[index] : 1;
      span.style.transform = `scaleX(${stretch.toFixed(4)})`;
    });
    // Measured at one width only; a later zoom keeps the same stretch.
  }, [pieces, shown]);

  // While selecting, a blank layer under the words keeps the selection from jumping when the
  // pointer crosses the gaps between lines (pdf.js' "endOfContent").
  useEffect(() => {
    const el = layer.current;
    if (!el) return;
    const start = () => el.classList.add("is-selecting");
    const stop = () => {
      const selection = document.getSelection();
      if (!selection || selection.isCollapsed || !el.contains(selection.anchorNode))
        el.classList.remove("is-selecting");
      else window.setTimeout(() => el.classList.remove("is-selecting"), 0);
    };
    const onChange = () => {
      const selection = document.getSelection();
      if (selection && !selection.isCollapsed && el.contains(selection.anchorNode)) start();
    };
    el.addEventListener("pointerdown", start);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    document.addEventListener("selectionchange", onChange);
    return () => {
      el.removeEventListener("pointerdown", start);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      document.removeEventListener("selectionchange", onChange);
    };
  }, [shown, mine]);

  // Words a search found: marked on the page (the same tint as a selection), whole words only.
  const foundKey = found?.join("\u0000") ?? "";
  useEffect(() => {
    const registry = (globalThis as { CSS?: { highlights?: Map<string, unknown> } }).CSS
      ?.highlights;
    const Highlight = (globalThis as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
    if (!registry || !Highlight) return;
    const el = layer.current;
    if (!el || !foundKey || !shown) {
      registry.delete("bkr-found");
      return;
    }
    const terms = foundKey.split("\u0000").filter(Boolean);
    const ranges: Range[] = [];
    const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(
      `(?<![\\p{L}\\p{N}])(${terms.map(escape).join("|")})(?![\\p{L}\\p{N}])`,
      "giu",
    );
    for (const span of Array.from(el.querySelectorAll("span"))) {
      const node = span.firstChild;
      if (!node || node.nodeType !== Node.TEXT_NODE) continue;
      const text = node.textContent ?? "";
      for (const match of text.matchAll(re)) {
        const range = document.createRange();
        range.setStart(node, match.index ?? 0);
        range.setEnd(node, (match.index ?? 0) + match[0].length);
        ranges.push(range);
      }
    }
    if (ranges.length) registry.set("bkr-found", new Highlight(...ranges));
    else registry.delete("bkr-found");
    return () => {
      registry.delete("bkr-found");
    };
  }, [foundKey, shown, pieces]);

  // The reader's highlights: soft colour under the words, one band per line (padded a little,
  // so a band covers its first and last letters whatever the font), drawn over the picture with
  // "multiply" so the printed words stay black; and a small mark in the margin for each note. Kept
  // as parts of the page box, so zooming or a new width needs no work.
  const marksKey = (marks ?? [])
    .map((m) => `${m.id}:${m.start}:${m.end}:${m.color}:${m.note ? 1 : 0}`)
    .join("|");
  const [paint, setPaint] = useState<{ bands: Band[]; pins: { id: string; top: number }[] }>({
    bands: [],
    pins: [],
  });
  useIsoLayoutEffect(() => {
    const el = layer.current;
    const page = box.current;
    if (!el || !page || !shown || !marks?.length) {
      setPaint((was) => (was.bands.length || was.pins.length ? { bands: [], pins: [] } : was));
      return;
    }
    const pageBox = page.getBoundingClientRect();
    if (!pageBox.width || !pageBox.height) return;
    const bands: Band[] = [];
    const pins: { id: string; top: number }[] = [];
    for (const mark of marks) {
      const range = layerRange(el, mark.start, mark.end);
      if (!range) continue;
      const lines = lineBoxes(Array.from(range.getClientRects()));
      lines.forEach((r, index) => {
        const padX = r.height * 0.14;
        const padY = r.height * 0.06;
        bands.push({
          key: `${mark.id}-${index}`,
          color: mark.color,
          left: ((r.left - padX - pageBox.left) / pageBox.width) * 100,
          top: ((r.top - padY - pageBox.top) / pageBox.height) * 100,
          width: ((r.width + padX * 2) / pageBox.width) * 100,
          height: ((r.height + padY * 2) / pageBox.height) * 100,
        });
      });
      if (mark.note && lines[0])
        pins.push({
          id: mark.id,
          top: ((lines[0].top + lines[0].height / 2 - pageBox.top) / pageBox.height) * 100,
        });
    }
    setPaint({ bands, pins });
    // The marks' own key stands for the list.
  }, [marksKey, shown, pieces]);
  const pins = paint.pins;

  // The Arabic page: the largest size at which it fits the page; past the smallest, it scrolls.
  // Sizes are parts of the page width, so zooming keeps the fit.
  const arabicBody = useRef<HTMLDivElement | null>(null);
  const arabicBlocks = arabic?.status === "ready" ? arabic.blocks : null;
  useIsoLayoutEffect(() => {
    const el = arabicBody.current;
    if (!el || !arabicBlocks) return;
    el.classList.remove("is-scroll");
    for (const size of ARABIC_SIZES) {
      el.style.setProperty("--ar-size", String(size));
      if (el.scrollHeight <= el.clientHeight + 1) return;
    }
    el.classList.add("is-scroll");
  }, [arabicBlocks]);

  const problem = failed || (pictureFailed ? "ما قدرت أفتح الصفحة" : "");

  return (
    <div
      ref={box}
      className="bkr-page"
      style={{ width, height, background: view?.color ?? undefined }}
      data-loaded={ready ? "" : undefined}
    >
      {/* A blurred preview of the real page, until its picture is in. */}
      {!shown && preview && (
        <img src={preview} alt="" className="bkr-preview" aria-hidden="true" draggable={false} />
      )}
      {/* Without a preview: the page's real lines, faint, until its picture is in. */}
      {!shown && !preview && mine && (
        <div className="bkr-ghost" aria-hidden="true">
          {mine.runs.slice(0, GHOST_MAX).map(([, left, top, w, h], index) => (
            <i
              key={index}
              style={{
                left: `${left * 100}%`,
                top: `${(top + h * 0.2) * 100}%`,
                width: `${w * 100}%`,
                height: `${h * 60}%`,
              }}
            />
          ))}
        </div>
      )}
      {shown && sharp && (
        <img
          key={sharp.path}
          src={sharp.src}
          alt=""
          className={`bkr-picture${sharp.fade ? " is-fading" : ""}`}
          draggable={false}
        />
      )}
      {shown && mine && paint.bands.length > 0 && (
        <div className="bkr-marks" aria-hidden="true">
          {paint.bands.map((band) => (
            <i
              key={band.key}
              data-color={band.color}
              style={{
                left: `${band.left}%`,
                top: `${band.top}%`,
                width: `${band.width}%`,
                height: `${band.height}%`,
              }}
            />
          ))}
        </div>
      )}
      {shown && mine && (
        <div
          ref={(node) => {
            layer.current = node;
            if (typeof textRef === "function") textRef(node);
            else if (textRef) textRef.current = node;
          }}
          className="bkr-text"
          dir="ltr"
          lang="und"
          data-book-text=""
          data-seg=""
        >
          {pieces.map((piece) => (
            <span
              key={piece.key}
              style={{
                left: `${piece.left * 100}%`,
                top: `${piece.top * 100}%`,
                fontSize: `${piece.h * 100}cqh`,
              }}
            >
              {piece.text}
            </span>
          ))}
          <div className="bkr-end" />
        </div>
      )}
      {shown &&
        mine &&
        pins.map((pin) => (
          <button
            key={pin.id}
            type="button"
            className="bkr-pin"
            data-side={marksSide}
            style={{ top: `${pin.top}%` }}
            aria-label="الملاحظة"
            title="الملاحظة"
            onClick={() => onMark?.(pin.id)}
          >
            <StickyNote size={13} aria-hidden="true" />
          </button>
        ))}
      {arabic?.status === "loading" && (
        <div className="bkr-ar is-loading" dir="rtl" role="status">
          <p className="bkr-ar-wait">يوزيوا عم تترجم الصفحة…</p>
          <div className="bkr-ar-lines" aria-hidden="true">
            {[92, 100, 86, 97, 64, 0, 95, 100, 89, 78, 0, 98, 91, 70].map((w, index) =>
              w ? <i key={index} style={{ width: `${w}%` }} /> : <b key={index} />,
            )}
          </div>
        </div>
      )}
      {arabicBlocks && (
        <div className="bkr-ar" dir="rtl" lang="ar">
          <div ref={arabicBody} className="bkr-ar-body">
            {arabicBlocks.map((block, index) => {
              const Tag =
                block.kind === "heading" ? "h3" : block.kind === "quote" ? "blockquote" : "p";
              return (
                <Tag
                  key={index}
                  className={`bkr-ar-${block.kind}`}
                  style={{ ["--i" as string]: Math.min(index, 12) }}
                >
                  {block.text}
                </Tag>
              );
            })}
          </div>
          <p className="bkr-ar-foot">
            صفحة {(view?.page ?? 0).toLocaleString("ar-EG")} · ترجمة يوزيوا
          </p>
        </div>
      )}
      {view && !view.hasText && ready && <p className="bkr-badge">صفحة صورة بدون نص، ما بتنحدد</p>}
      {!shown && slow && !problem && (
        <span className="bkr-spin" role="status" aria-label="جاري تحميل الصفحة">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
        </span>
      )}
      {problem && (
        <button
          type="button"
          className="bkr-retry"
          onClick={() => {
            setPictureFailed(false);
            setAttempt((n) => n + 1);
            onRetry();
          }}
        >
          <RotateCcw size={14} aria-hidden="true" />
          {problem} · جرّب مرة ثانية
        </button>
      )}
    </div>
  );
});
