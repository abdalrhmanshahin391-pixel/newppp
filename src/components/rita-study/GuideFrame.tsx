import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { renderGuideHtml } from "@/lib/guides/guide-html";
import { guideSlides, type GuideContent } from "@/lib/guides/guide-content";
import { packPages, pageSlides, type GuidePart } from "@/lib/guides/guide-pages";

/** The frame's width before it is fitted to its pane (the sheet inside is at most 640px). */
const START_WIDTH = 664;

const SCALE_MIN = 0.5;
const SCALE_MAX = 3;

/** The grey under the sheet, inside the frame (the frame is as tall as the sheet and this). */
const FRAME_BOTTOM = 40;
/** The page switcher at the bottom of the pane (40px buttons in a 4px pill), and a little slack. */
const SWITCHER = 52;

/** The guide's parts as measured in its document, and the pages they were packed into. */
type Layout = {
  /** A whole part, or one line of a list or a table (`group`: its section in `groups`). */
  parts: { element: HTMLElement; slide: number; group?: number }[];
  slides: HTMLElement[];
  groups: HTMLElement[];
  pages: number[][];
  /** The sheet's height that reaches the switcher, so every page is a full page. */
  fill: number;
};

/** The lines of a list or a table that may go on over the next page (none: the part is whole). */
function linesOf(part: Element): HTMLElement[] {
  if (part.tagName !== "SECTION") return [];
  const lines = Array.from(
    part.querySelectorAll<HTMLElement>(
      ":scope > ul.rules > li, :scope > p, :scope > table > tbody > tr",
    ),
  );
  return lines.length >= 2 ? lines : [];
}

/** A part is, holds or sits inside the element (a section holds its lines). */
const touches = (part: HTMLElement, element: Element) =>
  part === element || part.contains(element) || element.contains(part);

/** Height with the margins. */
function outerHeight(element: HTMLElement): number {
  const style = element.ownerDocument.defaultView?.getComputedStyle(element);
  const margins = style ? parseFloat(style.marginTop) + parseFloat(style.marginBottom) : 0;
  return element.getBoundingClientRect().height + (Number.isFinite(margins) ? margins : 0);
}

export type GuideFrameHandle = {
  document: () => Document | null;
  window: () => Window | null;
  scrollToSection: (id: string, smooth?: boolean) => void;
  /** Scrolls to a named piece and flashes it once. */
  showPiece: (id: string) => void;
  /** The transparent layer over the sheet that receives pen, finger and mouse. */
  layer: () => HTMLDivElement | null;
  /** A point on screen in the sheet's own units (what the frame's document measures in). */
  toSheet: (clientX: number, clientY: number) => { x: number; y: number };
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * The guide on the right: the same template, words and fonts as the PDF, as a page so the learner
 * can select text on every device. It sits in an isolated frame with no script (the page reads the
 * selection from outside), and every piece carries its stable name (data-block / data-seg).
 *
 * The frame is as tall as the whole sheet and never scrolls itself: the box around it scrolls, and
 * size changes use a transform. (Safari loses text selection inside a frame scaled with CSS `zoom`.)
 * Until the learner zooms by hand, the frame is as wide as its pane at its real size (scale 1) and
 * the sheet inside reflows to that width (at most 640px, grey around it): the text stays readable
 * on a phone instead of a whole page being shrunk. Two fingers on a touch screen, or a pinch on a
 * trackpad, then zoom around the fingers from there.
 */
export const GuideFrame = forwardRef<
  GuideFrameHandle,
  {
    content: GuideContent;
    title: string;
    /** The free conversation's board, just written: its parts come in one after another. */
    reveal?: boolean;
    onLoad?: (doc: Document) => void;
    /** Called (at most once per frame) when the reading place changes, with the sheet's y in view. */
    onScroll?: (readingY: number) => void;
  }
>(function GuideFrame({ content, title, reveal: arrive = false, onLoad, onScroll }, ref) {
  const scroller = useRef<HTMLDivElement | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const hit = useRef<HTMLDivElement | null>(null);
  const scale = useRef(1);
  /** The frame's own width (its layout width, before the zoom transform). */
  const width = useRef(START_WIDTH);
  const height = useRef(1200);
  const fitted = useRef(true);
  /** Set below (it needs the functions declared after fit). */
  const paginateRef = useRef<() => void>(() => undefined);
  /** Slides, as the guide's writer split it (an old one-page guide has one). */
  const slides = useMemo(() => guideSlides(content), [content]);
  /**
   * Pages, like the pages of a book: one shows at a time. Until the guide is measured each slide is
   * a page; then the pane is filled with as many parts as fit (guide-pages.ts).
   */
  const layout = useRef<Layout | null>(null);
  const [pageTitles, setPageTitles] = useState<string[]>(() => slides.map((item) => item.title));
  const [slide, setSlide] = useState(0);
  const current = useRef(0);
  const scrolled = useRef(onScroll);
  scrolled.current = onScroll;

  const html = useMemo(() => {
    const origin = typeof window === "undefined" ? "" : window.location.origin;
    return renderGuideHtml(content, {
      anchors: true,
      screen: true,
      draft: false,
      reveal: arrive,
      fontBase: `${origin}/fonts/guides/`,
    });
  }, [arrive, content]);

  /** Where the sheet starts inside the scrolling box (it is centred when narrower). */
  const offsetX = () => {
    const box = scroller.current;
    return box ? Math.max(0, (box.clientWidth - width.current * scale.current) / 2) : 0;
  };

  /** Applies a scale; `anchor` is a point in sheet units that stays under the same screen spot. */
  const apply = useCallback(
    (next: number, anchor?: { x: number; y: number; sx: number; sy: number }) => {
      const box = scroller.current;
      const st = stage.current;
      const el = frame.current;
      if (!box || !st || !el) return;
      scale.current = next;
      el.style.width = `${width.current}px`;
      st.style.width = `${width.current * next}px`;
      st.style.height = `${height.current * next}px`;
      el.style.transform = `scale(${next})`;
      if (anchor) {
        box.scrollLeft = anchor.x * next + offsetX() - anchor.sx;
        box.scrollTop = anchor.y * next - anchor.sy;
      }
    },
    [],
  );

  const fit = useCallback(() => {
    const box = scroller.current;
    if (!box || !fitted.current || box.clientWidth === 0) return;
    // Keep the same place in the text while the sheet reflows to the new width.
    const before = Math.max(1, height.current);
    const ratio = box.scrollTop / (before * scale.current);
    width.current = box.clientWidth;
    apply(1);
    // The new height arrives with the sheet's resize (measure); place the reader again then too,
    // and fill the pane's new size with pages again.
    requestAnimationFrame(() => {
      paginateRef.current();
      box.scrollTop = ratio * height.current;
    });
  }, [apply]);

  const measure = useCallback(() => {
    const doc = frame.current?.contentDocument;
    const sheet = doc?.querySelector(".sheet");
    if (!doc || !sheet) return;
    // The page padding below the sheet is part of the frame.
    const next = Math.ceil(sheet.getBoundingClientRect().bottom + FRAME_BOTTOM);
    if (next > 0 && next !== height.current) {
      height.current = next;
      if (frame.current) frame.current.style.height = `${next}px`;
      apply(scale.current);
    }
  }, [apply]);

  /** Shows one page (and only it) and goes back to its top. */
  const showSlide = useCallback(
    (next: number, toTop = true) => {
      const doc = frame.current?.contentDocument;
      const paged = layout.current;
      const count = paged ? paged.pages.length : slides.length;
      const index = Math.max(0, Math.min(count - 1, next));
      current.current = index;
      setSlide(index);
      if (doc && paged) {
        const on = new Set(paged.pages[index]);
        const slidesOn = new Set([...on].map((part) => paged.parts[part]?.slide));
        const groupsOn = new Set([...on].map((part) => paged.parts[part]?.group));
        paged.parts.forEach((part, i) => part.element.toggleAttribute("data-off", !on.has(i)));
        paged.groups.forEach((element, i) => element.toggleAttribute("data-off", !groupsOn.has(i)));
        paged.slides.forEach((element, i) => element.toggleAttribute("data-off", !slidesOn.has(i)));
        const sheet = doc.querySelector<HTMLElement>(".sheet");
        if (sheet) {
          sheet.style.boxSizing = "border-box";
          sheet.style.minHeight = `${Math.max(0, Math.floor(paged.fill))}px`;
        }
      } else if (doc && slides.length > 1) doc.documentElement.dataset.slide = String(index);
      measure();
      const box = scroller.current;
      if (toTop && box) box.scrollTop = 0;
      // The parts in view changed: tell the page where the learner reads now.
      requestAnimationFrame(() => {
        if (box) scrolled.current?.((box.scrollTop + box.clientHeight / 3) / scale.current);
      });
    },
    [measure, slides.length],
  );

  /**
   * Measures the guide's parts at the pane's size and packs them into pages that fill it, keeping
   * the learner on the page with the part they were reading. Only at the fitted size: a learner who
   * zoomed by hand keeps the pages they had.
   */
  const paginate = useCallback(() => {
    const doc = frame.current?.contentDocument;
    const box = scroller.current;
    const sheet = doc?.querySelector<HTMLElement>(".sheet");
    const head = doc?.querySelector<HTMLElement>(".head");
    const view = doc?.defaultView;
    if (!doc || !box || !sheet || !head || !view || slides.length < 2) return;
    if (!fitted.current || box.clientHeight === 0) return;
    // The part the learner is on: the first of their page, or of their slide before any paging.
    const before = layout.current;
    const reading = before
      ? (before.parts[before.pages[current.current]?.[0] ?? -1]?.element ?? null)
      : (doc.querySelector(`.slide[data-slide="${current.current}"] > :not(.slide-title)`) ??
        null);
    // Measure with every part showing.
    const root = doc.documentElement;
    delete root.dataset.slide;
    root.dataset.paged = "";
    for (const element of doc.querySelectorAll("[data-off]")) element.removeAttribute("data-off");
    sheet.style.minHeight = "";
    const slideElements = Array.from(doc.querySelectorAll<HTMLElement>(".slide"));
    const parts: Layout["parts"] = [];
    const groups: HTMLElement[] = [];
    // A section's own height around its lines: its heading, a table's head, a card's padding.
    const heads: number[] = [];
    slideElements.forEach((element, slideIndex) => {
      for (const child of Array.from(element.children) as HTMLElement[]) {
        if (child.classList.contains("slide-title")) continue;
        const lines = linesOf(child);
        if (!lines.length) {
          parts.push({ element: child, slide: slideIndex });
          continue;
        }
        const group = groups.push(child) - 1;
        const total = lines.reduce((sum, line) => sum + outerHeight(line), 0);
        heads[group] = Math.max(0, outerHeight(child) - total);
        for (const line of lines) parts.push({ element: line, slide: slideIndex, group });
      }
    });
    const titles = slideElements.map((element) => {
      const title = element.querySelector<HTMLElement>(":scope > .slide-title");
      return title ? outerHeight(title) : 0;
    });
    const sizes: GuidePart[] = parts.map((part) => ({
      slide: part.slide,
      group: part.group,
      height: outerHeight(part.element),
    }));
    // The frame's height that fits over the switcher, and the room for parts under the title.
    const pane = box.clientHeight / scale.current - SWITCHER;
    const padding = parseFloat(view.getComputedStyle(sheet).paddingBottom) || 0;
    const room = pane - FRAME_BOTTOM - padding - head.getBoundingClientRect().bottom - 8;
    const pages = packPages(sizes, titles, room, heads);
    layout.current = {
      parts,
      slides: slideElements,
      groups,
      pages,
      fill: pane - FRAME_BOTTOM - sheet.getBoundingClientRect().top,
    };
    setPageTitles(
      pages.map((page) =>
        pageSlides(sizes, page)
          .map((index) => slides[index]?.title ?? "")
          .filter(Boolean)
          .join(" · "),
      ),
    );
    const at = reading
      ? pages.findIndex((page) =>
          page.some((index) => parts[index] && touches(parts[index].element, reading)),
        )
      : 0;
    showSlide(at >= 0 ? at : 0, false);
  }, [showSlide, slides]);

  paginateRef.current = paginate;

  /** A piece on another page: turn to that page first (the pieces of other pages are hidden). */
  const reveal = useCallback(
    (element: Element | null) => {
      const paged = layout.current;
      if (paged && element) {
        const index = paged.pages.findIndex((page) =>
          page.some((part) => paged.parts[part] && touches(paged.parts[part].element, element)),
        );
        if (index >= 0 && index !== current.current) showSlide(index, false);
        return;
      }
      const holder = element?.closest("[data-slide]");
      const index = holder ? Number(holder.getAttribute("data-slide")) : current.current;
      if (Number.isFinite(index) && index !== current.current) showSlide(index, false);
    },
    [showSlide],
  );

  // A new guide starts on its first page, measured again once it is drawn.
  useEffect(() => {
    current.current = 0;
    layout.current = null;
    setSlide(0);
    setPageTitles(slides.map((item) => item.title));
  }, [content, slides]);

  // A quick sideways flick of one finger turns the slide, only while the sheet is not zoomed (then
  // a sideways move has nothing to scroll). Selecting with a finger holds first, so it is slower.
  useEffect(() => {
    const layer = hit.current;
    const box = scroller.current;
    if (!layer || !box || slides.length < 2) return;
    let start: { x: number; y: number; t: number } | null = null;
    const onStart = (event: TouchEvent) => {
      start =
        event.touches.length === 1
          ? { x: event.touches[0].clientX, y: event.touches[0].clientY, t: Date.now() }
          : null;
    };
    const onEnd = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (!start || !touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const quick = Date.now() - start.t < 320;
      start = null;
      if (!quick || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return;
      if (box.scrollWidth > box.clientWidth + 1) return;
      // The sheet reads left to right: a flick to the left shows the next slide.
      showSlide(current.current + (dx < 0 ? 1 : -1));
    };
    layer.addEventListener("touchstart", onStart, { passive: true });
    layer.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      layer.removeEventListener("touchstart", onStart);
      layer.removeEventListener("touchend", onEnd);
    };
  }, [showSlide, slides.length]);

  // The pane changes size (window, divider): refit while the learner has not zoomed by hand.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const observer = new ResizeObserver(() => fit());
    observer.observe(box);
    return () => observer.disconnect();
  }, [fit]);

  /** Zooms by `factor` around a point given in the scrolling box's own coordinates. */
  const zoomAround = useCallback(
    (factor: number, sx: number, sy: number) => {
      const box = scroller.current;
      if (!box) return;
      fitted.current = false;
      const old = scale.current;
      const next = clamp(old * factor, SCALE_MIN, SCALE_MAX);
      if (next === old) return;
      const x = (box.scrollLeft + sx - offsetX()) / old;
      const y = (box.scrollTop + sy) / old;
      apply(next, { x, y, sx, sy });
    },
    [apply],
  );

  // Trackpad pinch (and ctrl + wheel) over the grey margins around the sheet.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const rect = box.getBoundingClientRect();
      zoomAround(
        Math.exp(-event.deltaY * 0.01),
        event.clientX - rect.left,
        event.clientY - rect.top,
      );
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  }, [zoomAround]);

  // Scroll: tell the page where the learner is reading (in sheet units), once per frame.
  useEffect(() => {
    const box = scroller.current;
    if (!box || !onScroll) return;
    let frameId = 0;
    const onBoxScroll = () => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() =>
        onScroll((box.scrollTop + box.clientHeight / 3) / scale.current),
      );
    };
    box.addEventListener("scroll", onBoxScroll, { passive: true });
    return () => {
      box.removeEventListener("scroll", onBoxScroll);
      cancelAnimationFrame(frameId);
    };
  }, [onScroll]);

  /** The frame never scrolls or zooms itself; the box around it does. */
  const listen = useCallback((doc: Document) => {
    doc.documentElement.style.overflow = "hidden";
  }, []);

  /**
   * Two fingers on the layer over the sheet zoom around the fingers. The layer belongs to this page:
   * Safari runs no listener inside the locked frame, so every touch is read here, outside it.
   */
  useEffect(() => {
    const layer = hit.current;
    const box = scroller.current;
    if (!layer || !box) return;
    let pinch: { distance: number; scale: number } | null = null;
    const spread = (touches: TouchList) =>
      Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
    const onStart = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        pinch = { distance: spread(event.touches), scale: scale.current };
      }
    };
    const onMove = (event: TouchEvent) => {
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      const rect = box.getBoundingClientRect();
      const midX = (event.touches[0].clientX + event.touches[1].clientX) / 2 - rect.left;
      const midY = (event.touches[0].clientY + event.touches[1].clientY) / 2 - rect.top;
      const wanted = pinch.scale * (spread(event.touches) / Math.max(pinch.distance, 1));
      zoomAround(wanted / scale.current, midX, midY);
    };
    const onEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) pinch = null;
    };
    // Safari's own page zoom gesture would fight ours.
    const onGesture = (event: Event) => event.preventDefault();
    layer.addEventListener("touchstart", onStart, { passive: true });
    layer.addEventListener("touchmove", onMove, { passive: false });
    layer.addEventListener("touchend", onEnd, { passive: true });
    layer.addEventListener("touchcancel", onEnd, { passive: true });
    layer.addEventListener("gesturestart", onGesture);
    return () => {
      layer.removeEventListener("touchstart", onStart);
      layer.removeEventListener("touchmove", onMove);
      layer.removeEventListener("touchend", onEnd);
      layer.removeEventListener("touchcancel", onEnd);
      layer.removeEventListener("gesturestart", onGesture);
    };
  }, [zoomAround]);

  // The page may arrive already drawn by the server, and the frame can finish loading before
  // React listens: then hand over the document now (once per document).
  const handed = useRef<Document | null>(null);
  const handOver = () => {
    const doc = frame.current?.contentDocument;
    if (!doc || handed.current === doc || !doc.querySelector("[data-seg]")) return;
    handed.current = doc;
    listen(doc);
    if (slides.length > 1) doc.documentElement.dataset.slide = String(current.current);
    measure();
    fit();
    paginate();
    // Web fonts change the sheet's height (and so the pages) once they arrive.
    void doc.fonts?.ready.then(() => {
      measure();
      paginate();
    });
    const sheet = doc.querySelector(".sheet");
    if (sheet) new ResizeObserver(() => measure()).observe(sheet);
    onLoad?.(doc);
  };
  useEffect(() => {
    if (frame.current?.contentDocument?.readyState === "complete") handOver();
  });

  /** A piece's top inside the sheet, in sheet units (the frame never scrolls). */
  const topOf = (element: Element) => element.getBoundingClientRect().top;

  useImperativeHandle(ref, () => ({
    document: () => frame.current?.contentDocument ?? null,
    window: () => frame.current?.contentWindow ?? null,
    layer: () => hit.current,
    toSheet: (clientX, clientY) => {
      const rect = frame.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return { x: (clientX - rect.left) / scale.current, y: (clientY - rect.top) / scale.current };
    },
    scrollToSection: (id, smooth = true) => {
      const target = frame.current?.contentDocument?.getElementById(id);
      const box = scroller.current;
      if (!target || !box) return;
      reveal(target);
      box.scrollTo({
        top: Math.max(0, (topOf(target) - 16) * scale.current),
        behavior: smooth ? "smooth" : "auto",
      });
    },
    showPiece: (id) => {
      const doc = frame.current?.contentDocument;
      const box = scroller.current;
      const target =
        doc?.querySelector(`[data-seg="${CSS.escape(id)}"]`) ??
        doc?.querySelector(`[data-block="${CSS.escape(id)}"]`) ??
        doc?.getElementById(id);
      if (!target || !box) return;
      reveal(target);
      const rect = target.getBoundingClientRect();
      box.scrollTo({
        top: Math.max(0, (rect.top + rect.height / 2) * scale.current - box.clientHeight / 2),
        behavior: "smooth",
      });
      target.classList.remove("st-flash");
      void (target as HTMLElement).offsetWidth;
      target.classList.add("st-flash");
    },
  }));

  return (
    // The sheet is a left-to-right page: the box scrolls left to right whatever the page around it.
    <div ref={scroller} className="st-scroll" dir="ltr">
      <div ref={stage} className="st-stage" style={{ width: START_WIDTH, height: height.current }}>
        <iframe
          ref={frame}
          title={`ملف الدرس: ${title}`}
          srcDoc={html}
          // No allow-scripts: the guide never runs code. Same origin so the page can read and set the
          // selection from outside. (Safari then runs no listener inside the frame at all, so all
          // input is taken by the layer below, which belongs to this page.)
          sandbox="allow-same-origin"
          scrolling="no"
          className="st-frame"
          style={{ width: START_WIDTH, height: height.current }}
          onLoad={handOver}
        />
        <div ref={hit} className="st-hit" />
      </div>
      {pageTitles.length > 1 && (
        <nav className="st-slides" aria-label="صفحات الدرس">
          <button
            type="button"
            onClick={() => showSlide(slide - 1)}
            disabled={slide === 0}
            aria-label="الصفحة السابقة"
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <span className="st-slides-title" dir="ltr">
            <b>
              {slide + 1}/{pageTitles.length}
            </b>{" "}
            {pageTitles[slide]}
          </span>
          <button
            type="button"
            onClick={() => showSlide(slide + 1)}
            disabled={slide >= pageTitles.length - 1}
            aria-label="الصفحة الجاية"
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </nav>
      )}
    </div>
  );
});
