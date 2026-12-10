// The book reader: the same layout as the study page (Uzywa on the left, the page on the right, a
// draggable divider on wide screens, two tabs on phones, and the floating circle over both). Only
// the page being read is loaded (a light picture and its words), with the next one ready behind
// it, so a 500 MB book opens as fast as a short one and never freezes the device.
import { useEmithServerFn } from "@/hooks/useEmithServerFn";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { Group, Panel, Separator } from "react-resizable-panels";
import {
  ArrowRight,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Highlighter,
  Languages,
  Loader2,
  Maximize2,
  MoveHorizontal,
  StickyNote,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { PhraseDialog } from "@/components/rita/PhraseDialog";
import { FloatingOrb, type OrbState } from "@/components/rita-study/FloatingOrb";
import { RadialMenu, type RadialHandle } from "@/components/rita-study/RadialMenu";
import { StudyPracticeBody, type PracticeView } from "@/components/rita-study/StudyPracticePanel";
import { FloatingWindow, WindowDots } from "@/components/rita-study/FloatingWindow";
import {
  cardStylesFor,
  practiceTitle,
  type CardStyle,
  type StudyCard,
} from "@/lib/study/study-practice";
import { DEFAULT_ORB, snapToEdge, type OrbPosition } from "@/components/rita-study/orb-position";
import { readStudyMemory, writeStudyMemory } from "@/components/rita-study/study-memory";
import { installSoundUnlock, setSoundOn, soundOn } from "@/components/rita-study/tech-sound";
import { attachTechSelect, drawSelectionFx } from "@/components/rita-study/tech-select";
import { readReplySelection } from "@/components/rita-study/reply-selection";
import {
  playVoiceLine,
  prepareVoiceLine,
  warmVoiceLines,
  type VoiceCue,
} from "@/components/rita-study/voice-lines";
import {
  KIND_LABEL,
  LANGUAGE_NAMES,
  WHEEL_COLORS,
  WHEEL_REASONS,
  actionItem,
  languageFromId,
  languageItems,
  type RadialItem,
} from "@/components/rita-study/radial-items";
import { useExplanationLanguage } from "@/hooks/useExplanationLanguage";
import { MAX_PHRASE_CHARS } from "@/lib/rita-phrase";
import { availableActions, type PracticeAction, type StudyAction } from "@/lib/study/study-actions";
import {
  SETTLE_MS,
  aheadCount,
  bookSelectionKind,
  canTranslate,
  clampPage,
  metaBlock,
  crossedMilestone,
  minutesLeftLabel,
  nextChapterStart,
  paceSample,
  pageQuote,
  canMakeCards,
  pickTier,
  prefetchPlan,
  secondsPerPage,
  signWindow,
  tierPath,
  type Tier,
} from "@/lib/books-reader";
import {
  fetchBookmarks,
  fetchManifest,
  fetchMetaBlock,
  fetchPageWords,
  linksMissing,
  saveReadingPlace,
  setBookmark,
  signPagePaths,
  type PageMeta,
  type PageView,
  type PageWords,
  type ReaderBook,
  type BookManifest,
} from "@/lib/book-reader-data";
import {
  decodePicture,
  dropPicturesExcept,
  fetchPicture,
  lastPictureMs,
} from "@/lib/book-pictures";
import {
  BOOK_TEXT_ACTIONS,
  bookMakeCards,
  bookMakeMcq,
  bookStudyText,
  type BookTextAction,
} from "@/lib/books-study.functions";
import {
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_NAMES,
  highlightErrorText,
  highlightProblem,
  isHighlightColor,
  layerText,
  overlapping,
  placeOnPage,
  planHighlight,
  quoteAt,
  type Highlight,
  type HighlightColor,
  type HighlightPlan,
} from "@/lib/book-highlights";
import { deviceHighlights, serverHighlights, type NewHighlight } from "@/lib/book-highlights-data";
import { PAGE_TRANSLATION_COST, translationKey } from "@/lib/book-page-translation";
import {
  bookTranslatePage,
  type PageTranslationResult,
} from "@/lib/book-page-translation.functions";
import { BookPageView, type PageArabic, type PageMark } from "./BookPageView";
import { keepTranslation, readTranslation } from "./page-translation-store";
import { HighlightNote } from "./HighlightNote";
import { rangeOffsets } from "./highlight-layer";
import { BookScrubber } from "./BookScrubber";
import { BookPanel } from "./BookPanel";
import { BookRitaColumn, type BookAnswer } from "./BookRitaColumn";
import { useTurnGestures } from "./useTurnGestures";
import type { MyBookSource } from "@/components/books/mine/my-book-source";
import { drawWidth } from "@/lib/user-books";
import "@/components/rita-study/study-meaning.css";
import "./book-reader.css";
import { readSplit, SPLIT_KEY, useWide } from "./reader-layout";

/** Per browser: how the page fits ("page": all of it in view; "width": the pane's width). */
const FIT_KEY = "uzyra-book-fit";
/** Per browser: the first-visit tip about selecting was seen. */
const TIP_KEY = "uzyra-book-tip";
/** Per browser: the reader's last seconds per page (for "minutes left in the chapter"). */
const PACE_KEY = "uzyra-book-pace";
/** Per browser: "1" switches on zooming by finger (double tap, pinch). */
const ZOOM_KEY = "uzyra-book-gesture-zoom";
/** Per browser: the last highlight colour chosen (a note on a new highlight takes it). */
const COLOR_KEY = "uzyra-book-highlight-color";

/** The wheel's light for each highlight colour ("r g b"). */
const HIGHLIGHT_RIMS: Record<HighlightColor, string> = {
  yellow: "250 204 21",
  green: "74 222 128",
  blue: "96 165 250",
  pink: "244 114 182",
};

/** A highlight's note being written: on a saved highlight, or on the one it will make. */
type NoteSheet = {
  quote: string;
  color: HighlightColor;
  note: string;
  target: { id: string } | { page: number; plan: HighlightPlan; quote: string };
};

function readStore(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStore(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage can be blocked; it is only a convenience */
  }
}
const ZOOMS = [1, 1.25, 1.5, 2, 2.5];
/** Pages, words and links stay in memory this long (links are reused for hours). */
const PAGE_STALE_MS = 45 * 60 * 1000;
/** A private book's drawn pages are kept a shorter time (each is a picture in memory). */
const MINE_STALE_MS = 3 * 60 * 1000;

// ---- the queries behind a page --------------------------------------------------------------

function metaQuery(bookId: string, block: number, total: number) {
  return {
    queryKey: ["book-meta", bookId, block] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => fetchMetaBlock(bookId, block, total, signal),
    staleTime: Infinity,
    gcTime: PAGE_STALE_MS,
  };
}

/** How the reader's screen asks for pictures: the manifest (if any) and the pixels needed. */
type Sizing = { manifest: BookManifest | null; need: number };

/**
 * A page ready to show: its light info and its signed picture link. With a manifest, the light
 * info is already in memory and the picture is the size that fits the screen (900 / 1400 /
 * 2200 px); without one, light info is read 40 pages per request and the picture is 1400 px.
 */
function viewQuery(
  client: QueryClient,
  bookId: string,
  userId: string,
  page: number,
  total: number,
  dir: 1 | -1,
  sizing: Sizing,
  source?: MyBookSource | null,
) {
  const { manifest, need } = sizing;
  // A private book: the page is drawn on the device, in the width the screen needs. Its picture
  // address lives only while the query is cached (a few minutes), then it is let go.
  if (source)
    return {
      queryKey: ["book-view", bookId, page, String(drawWidth(need))] as const,
      queryFn: () => source.view(page, need),
      staleTime: MINE_STALE_MS,
      gcTime: MINE_STALE_MS,
      retry: 1,
      retryDelay: 1500,
    };
  const tierOf = (n: number): Tier => {
    const entry = manifest?.pages[n - 1];
    return entry ? pickTier(need, entry.tiers) : "std";
  };
  return {
    queryKey: ["book-view", bookId, page, tierOf(page)] as const,
    queryFn: async (): Promise<PageView> => {
      let meta: PageMeta;
      let known: (n: number) => string | undefined;
      if (manifest) {
        const entry = manifest.pages[page - 1];
        if (!entry) throw new Error("missing_page");
        meta = {
          page,
          width: entry.width,
          height: entry.height,
          imagePath: tierPath(bookId, page, tierOf(page), entry.type),
          hasText: entry.hasText,
          thumbhash: entry.thumbhash,
          color: entry.color,
        };
        known = (n) => {
          const other = manifest.pages[n - 1];
          return other ? tierPath(bookId, n, tierOf(n), other.type) : undefined;
        };
      } else {
        const own = await client.ensureQueryData(metaQuery(bookId, metaBlock(page), total));
        const found = own.find((m) => m.page === page);
        if (!found) throw new Error("missing_page");
        meta = found;
        // Light info already in memory (this block, and any other block read before).
        known = (n) =>
          client
            .getQueryData<PageMeta[]>(["book-meta", bookId, metaBlock(n)])
            ?.find((m) => m.page === n)?.imagePath;
      }
      const nearby = signWindow(page, total, dir);
      // A new batch only when fewer than 10 pages ahead are signed (or on their way).
      const close = Array.from({ length: 10 }, (_, i) => page + (i + 1) * dir)
        .map(known)
        .filter((path): path is string => Boolean(path));
      const batch = linksMissing(userId, [meta.imagePath, ...close]).length
        ? nearby.map(known).filter((path): path is string => Boolean(path))
        : [];
      const links = await signPagePaths(userId, [meta.imagePath, ...batch]);
      // Without a manifest, the other block of the window is read in the background.
      if (!manifest)
        for (const block of new Set(nearby.map(metaBlock)))
          if (block !== metaBlock(page))
            void client.prefetchQuery(metaQuery(bookId, block, total)).catch(() => undefined);
      const url = links[meta.imagePath];
      if (!url) throw new Error("no_link");
      return { ...meta, url };
    },
    staleTime: PAGE_STALE_MS,
    gcTime: PAGE_STALE_MS,
    retry: 1,
    retryDelay: 1500,
  };
}

function wordsQuery(bookId: string, page: number, source?: MyBookSource | null) {
  return {
    queryKey: ["book-words", bookId, page] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      source ? source.words(page) : fetchPageWords(bookId, page, signal),
    staleTime: PAGE_STALE_MS,
    gcTime: PAGE_STALE_MS,
  };
}

/**
 * The wheel on a book page: three slices. At the top "translate" (a faithful translation of the
 * selection; on a selection in Uzywa's own answers it is "explain" again), then meaning and
 * pronunciation, then flashcards. The other study options belong to the lessons.
 */
const BOOK_RING: StudyAction[] = ["explain", "meaning", "make_cards"];
const TRANSLATE_ITEM: RadialItem = {
  id: "translate",
  label: "ترجملي",
  Icon: Languages,
  color: WHEEL_COLORS.explain,
};
const BOOK_PRACTICE_NOTE = "من الجزء اللي حدّدته · بتضل هون طول ما الكتاب مفتوح";
const BOOK_REASONS: Partial<Record<string, string>> = {
  ...WHEEL_REASONS,
  translate: "حدّد كلمة أو جملة أو فقرة من الصفحة",
};

/**
 * What the reader selected: on the page, or (with `reply`) in one of Uzywa's answers, whose whole
 * text then stands for the page's text in the request (as in the lessons).
 */
type Picked = { page: number; quote: string; range: Range | null; reply?: string };
/** An answer in Uzywa's column, with what is needed to ask again. */
type Answer = BookAnswer & { action: BookTextAction; full: string; reply?: string };

/**
 * The lessons' "electronic" selection boxes: blue on the page, dark red in Uzywa's answers. They
 * stay drawn after the browser's own selection goes (a tap on the circle can clear it).
 */
function paintPicked(next: Picked | null, page: HTMLElement | null, replies: HTMLElement | null) {
  if (page) drawSelectionFx(document, next && !next.reply ? next.range : null, { host: page });
  if (replies)
    drawSelectionFx(document, next?.reply ? next.range : null, { host: replies, tone: "reply" });
}

/** Marks the reader's selection so it stays visible after the browser's own selection goes. */
function markPicked(range: Range | null) {
  const registry = (globalThis as { CSS?: { highlights?: Map<string, unknown> } }).CSS?.highlights;
  const Highlight = (globalThis as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
  if (!registry || !Highlight) return;
  if (range) registry.set("bkr-pick", new Highlight(range));
  else registry.delete("bkr-pick");
}

export function BookReader({
  book,
  userId,
  startPage,
  resumed = false,
  source = null,
}: {
  book: ReaderBook;
  userId: string;
  startPage: number;
  /** Opened at the page this reader stopped at (not page 1, not from the address). */
  resumed?: boolean;
  /**
   * A book read straight from its PDF: pages, words and search come from here. For a reader's own
   * book ("mine") the marks and place stay on the device; a library book keeps them on the account.
   */
  source?: MyBookSource | null;
}) {
  const onDevice = source?.kind === "mine" ? source : null;
  const wide = useWide(900);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"book" | "rita">("book");
  const [split] = useState(readSplit);
  const total = Math.max(1, book.pageCount);
  const [page, setPage] = useState(() => clampPage(startPage, total));
  const [zoom, setZoom] = useState(0);
  // The page opens as wide as its pane (a whole page fitted to the height left wide empty margins
  // beside it on a tablet, and its words too small to read); scrolling down reads the rest. "The
  // whole page" stays one button away, and a choice made with the button is kept.
  const [fit, setFit] = useState<"page" | "width">("width");
  useEffect(() => {
    const saved = readStore(FIT_KEY);
    if (saved === "width" || saved === "page") setFit(saved);
  }, []);
  const [tip, setTip] = useState(false);
  useEffect(() => setTip(readStore(TIP_KEY) !== "1"), []);
  const [jump, setJump] = useState(String(page));
  const memoryKey = `book:${book.id}`;

  // ---- the manifest (one request: every page's size and preview, the outline) ----------------
  const manifestOf = useQuery({
    queryKey: ["book-manifest", book.id] as const,
    queryFn: () => (source ? Promise.resolve(source.manifest) : fetchManifest(book.id)),
    staleTime: Infinity,
    gcTime: PAGE_STALE_MS,
  });
  // A private book's outline is read after its first page is on screen: it joins the manifest then.
  useEffect(() => {
    if (!source) return;
    let live = true;
    void source.outlineLater.then((outline) => {
      if (!live || !outline.length) return;
      queryClient.setQueryData<BookManifest>(["book-manifest", book.id], (old) =>
        old ? { ...old, outline } : old,
      );
    });
    return () => {
      live = false;
    };
  }, [book.id, queryClient, source]);
  // Until it answers, pages load the phase 1 way (it is one small request).
  const manifest = manifestOf.data ?? null;
  const lastShape = useRef(1.414);

  // ---- sizes -----------------------------------------------------------------------------------
  const scroller = useRef<HTMLDivElement | null>(null);
  const [pane, setPane] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const read = () => setPane({ width: el.clientWidth, height: el.clientHeight });
    const observer = new ResizeObserver(read);
    observer.observe(el);
    read();
    return () => observer.disconnect();
  }, [wide, tab]);
  // Thin margins on a phone, so the page takes the most room it can.
  const gutter = pane.width < 600 ? 8 : 12;
  const roomWidth = Math.max(220, pane.width - gutter * 2);
  const roomHeight = Math.max(220, pane.height - gutter * 2);
  const shape = manifest?.pages[page - 1]
    ? manifest.pages[page - 1].height / manifest.pages[page - 1].width
    : lastShape.current;
  const fitted =
    fit === "page" ? Math.min(roomWidth, roomHeight / shape, 980) : Math.min(roomWidth, 980);
  const pageWidth = Math.round(fitted * ZOOMS[zoom]);

  // The picture size asked for: the sheet's width × the screen's density (zoom included).
  const [density, setDensity] = useState(1);
  useEffect(() => setDensity(Math.min(3, window.devicePixelRatio || 1)), []);
  const sizing: Sizing = { manifest, need: pageWidth * density };
  // The size bucket pages are read ahead in: none until the manifest has answered and the pane is
  // measured (else the pages ahead would be fetched in the wrong size); a zoom that needs a bigger
  // size reads the pages ahead again in it.
  const sizeKey =
    manifestOf.isPending || !pane.width
      ? ""
      : manifest
        ? pickTier(sizing.need, ["mid", "std", "zoom"])
        : "std";

  // ---- the page, and the pages around it ------------------------------------------------------
  // The reading direction and the last turns decide what is fetched ahead.
  const dirRef = useRef<1 | -1>(1);
  const lastPage = useRef(page);
  const turns = useRef<number[]>([]);
  const [turn, setTurn] = useState(0);
  const [motion, setMotion] = useState(0);
  // The last turn came right after another (fast flipping): pictures wait for the reader to stop.
  const [flipping, setFlipping] = useState(false);
  if (lastPage.current !== page) {
    dirRef.current = page > lastPage.current ? 1 : -1;
    lastPage.current = page;
  }
  const current = useQuery({
    ...viewQuery(queryClient, book.id, userId, page, total, dirRef.current, sizing, source),
    // The manifest decides the size; wait for its answer (one small request) before the page.
    enabled: !manifestOf.isPending,
    // The previous page's sheet stays while the new page's info arrives (a few ms when cached).
    placeholderData: keepPreviousData,
  });
  // A placeholder of another page is not shown; the same page in another size (zooming) is, so
  // its picture stays on screen until the new size is in.
  const view =
    current.isPlaceholderData && current.data?.page !== page ? null : (current.data ?? null);
  if (current.data) lastShape.current = current.data.height / current.data.width;

  const sizingRef = useRef(sizing);
  sizingRef.current = sizing;

  // The words wait until the reader stays on a page; pages read ahead are already there.
  const [settled, setSettled] = useState(page);
  const wordsOf = useQuery({ ...wordsQuery(book.id, page, source), enabled: settled === page });
  const words: PageWords | null = wordsOf.data && wordsOf.data.page === page ? wordsOf.data : null;

  useEffect(() => {
    // Turned again before the page on screen came in: the old plan is dropped.
    let alive = true;
    const timer = window.setTimeout(() => {
      setSettled(page);
      if (!sizeKey) return;
      const dir = dirRef.current;
      const ahead = aheadCount(turns.current, lastPictureMs());
      const plan = prefetchPlan(page, dir, total, ahead);
      const keepWords = new Set([page, ...plan.words]);
      const keepViews = new Set([page, ...plan.pictures]);
      // Flipped past: stop what is no longer wanted.
      void queryClient.cancelQueries({
        predicate: (q) =>
          q.queryKey[1] === book.id &&
          ((q.queryKey[0] === "book-words" && !keepWords.has(q.queryKey[2] as number)) ||
            (q.queryKey[0] === "book-view" && !keepViews.has(q.queryKey[2] as number))),
      });
      const wanted = new Set<string>();
      if (current.data && !current.isPlaceholderData) wanted.add(current.data.imagePath);
      const sizingNow = sizingRef.current;
      // The page on screen first: the pages ahead start once its picture is in (or after 1.5 s).
      const first = queryClient
        .fetchQuery(viewQuery(queryClient, book.id, userId, page, total, dir, sizingNow, source))
        .then((view) => {
          wanted.add(view.imagePath);
          return decodePicture(view.imagePath, view.url, "high");
        })
        .catch(() => undefined);
      const onScreen = Promise.race([first, new Promise((done) => window.setTimeout(done, 1500))]);
      for (const n of plan.pictures) {
        const near = n === page + dir || n === page - dir;
        void onScreen
          .then(() =>
            alive
              ? queryClient.fetchQuery(
                  viewQuery(queryClient, book.id, userId, n, total, dir, sizingNow, source),
                )
              : null,
          )
          .then((next) => {
            if (!next || !alive) return;
            wanted.add(next.imagePath);
            // The pages right beside are decoded; the ones further ahead only cached.
            if (near) void decodePicture(next.imagePath, next.url, "low").catch(() => undefined);
            else fetchPicture(next.imagePath, next.url);
          })
          .catch(() => undefined);
      }
      void onScreen.then(() => alive && window.setTimeout(() => dropPicturesExcept(wanted), 0));
      for (const n of plan.words) void queryClient.prefetchQuery(wordsQuery(book.id, n, source));
    }, SETTLE_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id, page, total, queryClient, userId, sizeKey]);

  // The place is remembered (for this reader) and kept in the address (for a refresh); leaving
  // the tab or the app saves it at once.
  const pageNow = useRef(page);
  pageNow.current = page;
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      if (onDevice) onDevice.savePlace(pageNow.current);
      else void saveReadingPlace(userId, book.id, pageNow.current);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [book.id, onDevice, userId]);
  useEffect(() => {
    setJump(String(page));
    const timer = window.setTimeout(() => {
      if (onDevice) {
        onDevice.savePlace(page);
        void navigate({
          to: "/books/mine/$bookId",
          params: { bookId: book.id },
          search: { page },
          replace: true,
        });
        return;
      }
      void saveReadingPlace(userId, book.id, page);
      void navigate({
        to: "/books/$bookId/read",
        params: { bookId: book.id },
        search: { page },
        replace: true,
      });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [book.id, navigate, onDevice, page, userId]);

  // A private book's drawn pages: their picture addresses go when the reader stops caching them.
  useEffect(() => {
    if (!source) return;
    return queryClient.getQueryCache().subscribe((event) => {
      const key = event.query.queryKey;
      if (event.type !== "removed" || key[0] !== "book-view" || key[1] !== book.id) return;
      const data = event.query.state.data as PageView | undefined;
      if (data?.imagePath) source.release(data.imagePath);
    });
  }, [book.id, queryClient, source]);

  /**
   * What the server needs besides the selection: for a book read from its PDF, the page's own
   * text (read here); for a selection in Uzywa's answer, that answer's text instead.
   */
  async function ownPage(
    onPage: number,
    reply?: string,
  ): Promise<{ own?: true; pageText?: string }> {
    const own = source?.kind === "mine" ? { own: true as const } : {};
    if (reply) return { ...own, pageText: reply.slice(0, 60000) };
    if (!source) return {};
    const data = await queryClient.ensureQueryData(wordsQuery(book.id, onPage, source));
    return { ...own, pageText: data.text };
  }

  // ---- the selection ---------------------------------------------------------------------------
  const textLayer = useRef<HTMLDivElement | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const pickedRef = useRef<Picked | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuOpenRef = useRef(false);
  menuOpenRef.current = menuOpen;
  const pageRef = useRef<PageWords | null>(null);
  // Only the words of the page on screen can be selected.
  pageRef.current = words;

  const ritaBox = useRef<HTMLDivElement | null>(null);
  const keepPicked = useCallback((next: Picked | null) => {
    pickedRef.current = next;
    setPicked(next);
    markPicked(next && !next.reply ? next.range : null);
    paintPicked(next, textLayer.current, ritaBox.current);
  }, []);

  useEffect(() => {
    // Saved 120ms after it stops changing, before any menu opens: on a phone the tap on the circle
    // can clear the browser's selection, so the copy must exist first.
    let timer = 0;
    const onChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const selection = document.getSelection();
        const layer = textLayer.current;
        const data = pageRef.current;
        if (!selection || selection.isCollapsed || !selection.rangeCount || !layer || !data) {
          // A selection in an answer is kept by its own engine (above).
          if (!menuOpenRef.current && selection?.isCollapsed && !pickedRef.current?.reply)
            keepPicked(null);
          return;
        }
        const range = selection.getRangeAt(0);
        if (!layer.contains(range.commonAncestorContainer)) return;
        const found = pageQuote(selection.toString(), data.text, 0);
        if (!found) return;
        keepPicked({ page: data.page, quote: found.quote, range: range.cloneRange() });
        setTip(false);
        writeStore(TIP_KEY, "1");
      }, 120);
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
      markPicked(null);
    };
  }, [keepPicked]);

  // The page's words: the lessons' selection (press and drag with a pen or mouse, hold then drag
  // with a finger, double tap for the sentence), with its boxes and sounds.
  const [layerEl, setLayerEl] = useState<HTMLDivElement | null>(null);
  // The page view hands its layer over on every render (null, then the same element): only a
  // real change is kept, or the reader would render again and again.
  const setTextLayer = useCallback((node: HTMLDivElement | null) => {
    textLayer.current = node;
    if (node) setLayerEl((was) => (was === node ? was : node));
    else queueMicrotask(() => !textLayer.current && setLayerEl(null));
  }, []);
  useEffect(() => {
    const layer = layerEl;
    if (!layer) return;
    const stop = attachTechSelect({
      doc: document,
      layer,
      host: layer,
      scope: "[data-book-text]",
      toSheet: (x, y) => ({ x, y }),
      onChange: (range) => {
        if (!range) {
          if (!menuOpenRef.current && !pickedRef.current?.reply) keepPicked(null);
          return;
        }
        const data = pageRef.current;
        const found = data ? pageQuote(range.toString(), data.text, 0) : null;
        if (!data || !found) return;
        keepPicked({ page: data.page, quote: found.quote, range: range.cloneRange() });
        setTip(false);
        writeStore(TIP_KEY, "1");
      },
    });
    // Still selected (a re-render made the layer again): its boxes come back.
    paintPicked(pickedRef.current, layer, null);
    return () => {
      stop();
      layer.querySelector("#st-fx")?.remove();
    };
  }, [keepPicked, layerEl]);

  // Uzywa's answers: the same selection in her dark red, as in the lessons.
  const [replyEl, setReplyEl] = useState<HTMLDivElement | null>(null);
  const setRitaBox = useCallback((node: HTMLDivElement | null) => {
    ritaBox.current = node;
    setReplyEl(node);
  }, []);
  useEffect(() => {
    const root = replyEl;
    if (!root) return;
    const stop = attachTechSelect({
      doc: document,
      layer: root,
      host: root,
      tone: "reply",
      scope: "[data-reply-text]",
      toSheet: (x, y) => ({ x, y }),
      onChange: (range) => {
        if (!range) {
          if (!menuOpenRef.current && pickedRef.current?.reply) keepPicked(null);
          return;
        }
        const read = readReplySelection(root);
        if (!read || "problem" in read) return;
        const answer = (range.startContainer.parentElement?.closest("[data-answer-page]") ??
          null) as HTMLElement | null;
        keepPicked({
          page: Number(answer?.dataset.answerPage) || pageNow.current,
          quote: read.exact,
          range: read.range,
          reply: read.reply,
        });
      },
    });
    let redrawFrame = 0;
    const redraw = () => {
      cancelAnimationFrame(redrawFrame);
      redrawFrame = requestAnimationFrame(() => {
        const now = pickedRef.current;
        if (now?.reply) paintPicked(now, null, root);
      });
    };
    root.addEventListener("scroll", redraw, true);
    const resize = new ResizeObserver(redraw);
    resize.observe(root);
    return () => {
      cancelAnimationFrame(redrawFrame);
      resize.disconnect();
      root.removeEventListener("scroll", redraw, true);
      stop();
      root.querySelector("#st-fx-reply")?.remove();
    };
  }, [keepPicked, replyEl]);

  // The page's boxes follow a zoom or a new size of the pane.
  useEffect(() => {
    const now = pickedRef.current;
    if (!now || now.reply) return;
    const frame = requestAnimationFrame(() => paintPicked(now, textLayer.current, null));
    return () => cancelAnimationFrame(frame);
  }, [pageWidth, zoom, wide, tab]);

  // A new page: the old selection goes with the old page (a selection in an answer stays).
  useEffect(() => {
    if (pickedRef.current && !pickedRef.current.reply && pickedRef.current.page !== page) {
      document.getSelection()?.removeAllRanges();
      keepPicked(null);
    }
  }, [keepPicked, page]);

  // The circle's lines are decoded the first time it opens, so a quick answer finds its line.
  useEffect(() => {
    if (menuOpen) warmVoiceLines([...BOOK_RING, "translate"]);
  }, [menuOpen]);

  const kind = picked ? bookSelectionKind(picked.quote) : null;
  const actions: StudyAction[] = kind
    ? [
        ...availableActions(kind).filter(
          (action) =>
            BOOK_RING.includes(action) &&
            (action !== "meaning" ||
              (/[A-Za-zÀ-ÿ]/.test(picked!.quote) && picked!.quote.length <= MAX_PHRASE_CHARS)),
        ),
        // A long paragraph still makes cards (its important words or its sentences).
        ...(kind === "too_long" && canMakeCards(picked!.quote) ? (["make_cards"] as const) : []),
      ]
    : [];

  // ---- highlights and notes («ظلّل» on the circle, «دفتري» in the panel) -------------------------
  // A library book's are on the reader's account, a private book's on this device.
  const highlightStore = useMemo(
    () => (onDevice ? deviceHighlights(book.id) : serverHighlights(book.id)),
    [book.id, onDevice],
  );
  const highlightKey = useMemo(
    () => ["book-highlights", book.id, userId] as const,
    [book.id, userId],
  );
  const highlightsOf = useQuery({
    queryKey: highlightKey,
    queryFn: () => highlightStore.list(),
    staleTime: Infinity,
  });
  // null: the database has no highlights yet (the slice says so); while loading, none.
  const highlightsMissing = highlightsOf.data === null;
  const highlights = useMemo(() => highlightsOf.data ?? [], [highlightsOf.data]);
  // This page's highlights, placed in its words (a highlight whose words are gone is left out).
  const pageMarks = useMemo<PageMark[]>(() => {
    if (!words) return [];
    const mine = highlights.filter((h) => h.page === words.page);
    if (!mine.length) return [];
    const text = layerText(words.runs);
    return mine.flatMap((h) => {
      const at = placeOnPage(text, h);
      return at ? [{ id: h.id, start: at.start, end: at.end, color: h.color, note: h.note }] : [];
    });
  }, [words, highlights]);
  // Where the selection is in the page's words, and what highlighting it would do.
  const pickedAt = useMemo(() => {
    const layer = textLayer.current;
    if (!picked || picked.reply || !picked.range || !layer) return null;
    return rangeOffsets(layer, picked.range);
  }, [picked]);
  const pickedPlan =
    picked && pickedAt
      ? planHighlight(highlights, picked.page, pickedAt.start, pickedAt.end)
      : null;
  const pickedTouches =
    picked && pickedAt ? overlapping(highlights, picked.page, pickedAt.start, pickedAt.end) : [];
  const [noteSheet, setNoteSheet] = useState<NoteSheet | null>(null);

  const setHighlights = (change: (list: Highlight[]) => Highlight[]) =>
    queryClient.setQueryData<Highlight[] | null>(highlightKey, (was) => change(was ?? []));
  const lastColor = (): HighlightColor => {
    const saved = readStore(COLOR_KEY);
    return isHighlightColor(saved) ? saved : "yellow";
  };
  const clearPicked = () => {
    document.getSelection()?.removeAllRanges();
    keepPicked(null);
  };

  /** Saves a highlight at once on screen, then where it is kept (undone if that fails). */
  function saveHighlight(input: NewHighlight) {
    const before = queryClient.getQueryData<Highlight[] | null>(highlightKey) ?? [];
    const now = new Date().toISOString();
    const shown: Highlight = {
      id: `tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      bookId: book.id,
      page: input.page,
      start: input.start,
      end: input.end,
      quote: input.quote,
      color: input.color,
      note: input.note?.trim() || null,
      createdAt: now,
      updatedAt: now,
    };
    setHighlights((list) => [...list.filter((h) => !input.replace.includes(h.id)), shown]);
    highlightStore.put(input).then(
      (saved) => setHighlights((list) => list.map((h) => (h.id === shown.id ? saved : h))),
      (error: unknown) => {
        queryClient.setQueryData(highlightKey, before);
        say(highlightErrorText(error instanceof Error ? error.message : undefined));
      },
    );
  }

  function changeHighlight(id: string, patch: { note?: string | null; color?: HighlightColor }) {
    const before = queryClient.getQueryData<Highlight[] | null>(highlightKey) ?? [];
    setHighlights((list) =>
      list.map((h) =>
        h.id === id
          ? {
              ...h,
              ...(patch.color ? { color: patch.color } : {}),
              ...("note" in patch ? { note: patch.note?.trim() || null } : {}),
            }
          : h,
      ),
    );
    highlightStore.update(id, patch).catch((error: unknown) => {
      queryClient.setQueryData(highlightKey, before);
      say(highlightErrorText(error instanceof Error ? error.message : undefined));
    });
  }

  function removeHighlights(gone: readonly Highlight[]) {
    if (!gone.length) return;
    const before = queryClient.getQueryData<Highlight[] | null>(highlightKey) ?? [];
    const ids = gone.map((h) => h.id);
    setHighlights((list) => list.filter((h) => !ids.includes(h.id)));
    highlightStore.remove(ids).then(
      () =>
        say(gone.length === 1 ? "انشال التظليل" : `انشالت ${gone.length} تظليلات`, [
          "تراجع",
          () => {
            for (const h of gone)
              saveHighlight({
                page: h.page,
                start: h.start,
                end: h.end,
                quote: h.quote,
                color: h.color,
                note: h.note,
                replace: [],
              });
          },
        ]),
      () => {
        queryClient.setQueryData(highlightKey, before);
        say("ما زبط المسح. تأكد من النت.");
      },
    );
  }

  /** The circle's highlight ring: a colour, a note, or wiping what the selection covers. */
  function highlightPick(what: string) {
    const sel = pickedRef.current;
    const layer = textLayer.current;
    const data = pageRef.current;
    if (!sel || sel.reply || !sel.range || !layer || !data || sel.page !== data.page) return;
    const at = rangeOffsets(layer, sel.range);
    if (!at) return;
    const list = queryClient.getQueryData<Highlight[] | null>(highlightKey) ?? [];
    const plan = planHighlight(list, sel.page, at.start, at.end);
    const quote =
      plan.inside?.quote ?? quoteAt(layerText(data.runs), plan.start, plan.end, data.text);
    setMenuOpen(false);
    if (what === "clear") {
      removeHighlights(overlapping(list, sel.page, at.start, at.end));
      clearPicked();
      return;
    }
    const problem = highlightProblem(plan.start, plan.end, quote);
    if (problem) {
      say(problem);
      return;
    }
    if (what === "note") {
      setNoteSheet({
        quote,
        color: plan.inside?.color ?? lastColor(),
        note: plan.note ?? "",
        target: plan.inside ? { id: plan.inside.id } : { page: sel.page, plan, quote },
      });
      clearPicked();
      return;
    }
    if (!isHighlightColor(what)) return;
    writeStore(COLOR_KEY, what);
    if (plan.inside) {
      if (plan.inside.color !== what) changeHighlight(plan.inside.id, { color: what });
    } else {
      saveHighlight({
        page: sel.page,
        start: plan.start,
        end: plan.end,
        quote,
        color: what,
        note: plan.note,
        replace: plan.replace,
      });
    }
    clearPicked();
  }

  /** Opens a saved highlight's note (from its mark on the page, or from «دفتري»). */
  function openNote(id: string) {
    const h = (queryClient.getQueryData<Highlight[] | null>(highlightKey) ?? []).find(
      (x) => x.id === id,
    );
    if (!h) return;
    setNoteSheet({ quote: h.quote, color: h.color, note: h.note ?? "", target: { id: h.id } });
  }

  // ---- the circle ------------------------------------------------------------------------------
  const work = useRef<HTMLDivElement | null>(null);
  const orbButton = useRef<HTMLButtonElement | null>(null);
  const radial = useRef<RadialHandle | null>(null);
  const [orb, setOrb] = useState<OrbPosition>(() => readStudyMemory(memoryKey).orb ?? DEFAULT_ORB);
  const [movingOrb, setMovingOrb] = useState(false);
  const [openedByKey, setOpenedByKey] = useState(false);
  const [ringMode, setRingMode] = useState<"main" | "language" | "highlight">("main");
  const [sound, setSound] = useState(true);
  const explanation = useExplanationLanguage();
  useEffect(() => setSound(soundOn()), []);
  useEffect(() => installSoundUnlock(), []);
  useEffect(() => {
    if (!menuOpen) setRingMode("main");
  }, [menuOpen]);
  const moveOrb = useCallback(
    (next: OrbPosition) => {
      setOrb(next);
      writeStudyMemory(memoryKey, { orb: next });
    },
    [memoryKey],
  );

  // ---- Uzywa's answers --------------------------------------------------------------------------
  const textFn = useEmithServerFn(bookStudyText);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [phrase, setPhrase] = useState<{
    text: string;
    context: string;
    cue: VoiceCue | null;
  } | null>(null);

  async function ask(
    action: BookTextAction,
    quote: string,
    onPage: number,
    replace?: string,
    reply?: string,
  ) {
    // Uzywa's line for this action is made ready while the answer is written.
    const cue = prepareVoiceLine(action);
    const id = crypto.randomUUID();
    const entry: Answer = {
      id,
      action,
      label: action === "translate" ? TRANSLATE_ITEM.label : actionItem(action).label,
      quote: quote.length > 160 ? `${quote.slice(0, 157)}…` : quote,
      page: onPage,
      state: "loading",
      text: "",
      full: quote,
      reply,
    };
    setAnswers((list) =>
      replace ? list.map((a) => (a.id === replace ? entry : a)) : [...list, entry].slice(-30),
    );
    if (!wide) setTab("rita");
    const settle = (patch: Partial<BookAnswer>) =>
      setAnswers((list) => list.map((a) => (a.id === id ? { ...a, ...patch } : a)));
    try {
      const result = await textFn({
        data: {
          bookId: book.id,
          page: onPage,
          requestId: id,
          selection: quote,
          action,
          language: explanation.value,
          ...(await ownPage(onPage, reply)),
        },
      });
      if (result.ok) {
        playVoiceLine(cue);
        settle({ state: "done", text: result.text });
      } else settle({ state: "failed", text: result.message });
    } catch {
      settle({ state: "failed", text: "ما زبطت هالمرة. جرّب مرة ثانية." });
    }
  }

  // ---- flashcards and questions ----------------------------------------------------------------
  const cardsFn = useEmithServerFn(bookMakeCards);
  const mcqFn = useEmithServerFn(bookMakeMcq);
  const [making, setMaking] = useState<PracticeAction | null>(null);
  const [practiceView, setPracticeView] = useState<PracticeView | null>(null);
  // The floating window the cards show in (as in the lessons): it grows out of the circle, moves,
  // slides off the right edge with a tab to bring it back, and its X hides it (••• brings it back).
  const [win, setWin] = useState<{
    at: { x: number; y: number };
    shown: boolean;
    reveal: number;
  } | null>(null);
  const openWindow = useCallback(() => {
    const box = work.current;
    const at = box ? { x: orb.x * box.clientWidth, y: orb.y * box.clientHeight } : { x: 0, y: 0 };
    setWin((current) =>
      current
        ? { at: current.shown ? current.at : at, shown: true, reveal: current.reveal + 1 }
        : { at, shown: true, reveal: 0 },
    );
  }, [orb.x, orb.y]);
  const lastPractice = useRef<{
    action: PracticeAction;
    quote: string;
    page: number;
    reply?: string;
    /** The cards already made for this selection, per style: switching back is instant. */
    cards?: Partial<Record<CardStyle, StudyCard[]>>;
  } | null>(null);
  const practiceVersion = useRef(0);

  async function practice(action: PracticeAction, retry = false, wanted?: CardStyle) {
    if (making) return;
    const origin = retry ? lastPractice.current : picked ? { action, ...picked } : null;
    if (!origin) return;
    // The same selection keeps the cards it already has; a new one starts empty.
    const made = retry ? (lastPractice.current?.cards ?? {}) : {};
    lastPractice.current = {
      action,
      quote: origin.quote,
      page: origin.page,
      reply: origin.reply,
      cards: made,
    };
    const styles = action === "make_cards" ? cardStylesFor(origin.quote) : undefined;
    const style = styles ? (wanted && styles.includes(wanted) ? wanted : styles[0]) : undefined;
    const counts = () =>
      Object.fromEntries(Object.entries(made).map(([key, list]) => [key, list?.length ?? 0]));
    if (style && made[style]) {
      setPracticeView({
        id: crypto.randomUUID(),
        action,
        status: "ready",
        cards: made[style]!,
        questions: [],
        message: "",
        source: { title: book.title, quote: origin.quote },
        style,
        styles,
        counts: counts(),
      });
      openWindow();
      return;
    }
    const cue = prepareVoiceLine(action);
    const version = ++practiceVersion.current;
    const requestId = crypto.randomUUID();
    setMenuOpen(false);
    setPhrase(null);
    openWindow();
    setMaking(action);
    setPracticeView({
      id: requestId,
      action,
      status: "loading",
      cards: [],
      questions: [],
      message: "",
      source: { title: book.title, quote: origin.quote },
      style,
      styles,
      counts: counts(),
    });
    try {
      const input = {
        data: {
          bookId: book.id,
          page: origin.page,
          requestId,
          selection: origin.quote,
          ...(style ? { style } : {}),
          ...(await ownPage(origin.page, origin.reply)),
        },
      };
      if (action === "make_cards") {
        const result = await cardsFn(input);
        if (version !== practiceVersion.current) return;
        if (result.ok) playVoiceLine(cue);
        if (result.ok && style) made[style] = result.cards;
        setPracticeView(
          (view) =>
            view &&
            (result.ok
              ? { ...view, status: "ready", cards: result.cards, counts: counts() }
              : { ...view, status: "error", message: result.message, code: result.code }),
        );
      } else {
        const result = await mcqFn(input);
        if (version !== practiceVersion.current) return;
        if (result.ok) playVoiceLine(cue);
        setPracticeView(
          (view) =>
            view &&
            (result.ok
              ? { ...view, status: "ready", questions: result.questions }
              : { ...view, status: "error", message: result.message, code: result.code }),
        );
      }
    } catch {
      if (version === practiceVersion.current)
        setPracticeView(
          (view) =>
            view && {
              ...view,
              status: "error",
              message: "ما زبطت هالمرة. جرّب مرة ثانية.",
              code: "failed",
            },
        );
    } finally {
      if (version === practiceVersion.current) setMaking(null);
    }
  }

  function ringPick(id: string) {
    if (id === "highlight") return setRingMode("highlight");
    if (id === "hl:back") return setRingMode("main");
    if (id.startsWith("hl:")) return highlightPick(id.slice(3));
    if (id === "lang") return setRingMode("language");
    if (id === "lang:back") return setRingMode("main");
    const language = languageFromId(id);
    if (language) {
      explanation.setValue(language);
      setRingMode("main");
      return;
    }
    const sel = pickedRef.current;
    if (id === "translate") {
      if (!sel || sel.reply || !canTranslate(sel.quote)) return;
      setMenuOpen(false);
      setPhrase(null);
      void ask("translate", sel.quote, sel.page);
      return;
    }
    const action = id as StudyAction;
    if (!sel || !actions.includes(action)) return;
    if (action === "make_cards" || action === "make_mcq") return void practice(action);
    if (action === "meaning") {
      const from = sel.reply ?? pageRef.current?.text;
      setPhrase({
        text: sel.quote,
        context: from ? (pageQuote(sel.quote, from, 600)?.context ?? "") : "",
        cue: prepareVoiceLine("meaning"),
      });
      setMenuOpen(false);
      return;
    }
    if ((BOOK_TEXT_ACTIONS as readonly string[]).includes(action)) {
      setMenuOpen(false);
      setPhrase(null);
      void ask(action as BookTextAction, sel.quote, sel.page, undefined, sel.reply);
    }
  }

  const highlightItem: RadialItem = {
    id: "highlight",
    label: "ظلّل",
    Icon: Highlighter,
    color: HIGHLIGHT_RIMS.yellow,
    disabled: !picked || Boolean(picked.reply) || !pickedAt || highlightsMissing,
    disabledReason: highlightsMissing
      ? "التظليل بيشتغل بعد تحديث قاعدة البيانات"
      : picked?.reply
        ? "التظليل لكلام الكتاب بس"
        : "حدّد كلمة أو جملة من الصفحة",
  };
  const highlightRing: RadialItem[] = [
    ...HIGHLIGHT_COLORS.map((c) => ({
      id: `hl:${c}`,
      label: HIGHLIGHT_COLOR_NAMES[c],
      Icon: Highlighter,
      color: HIGHLIGHT_RIMS[c],
      checked: pickedPlan?.inside ? pickedPlan.inside.color === c : undefined,
    })),
    { id: "hl:note", label: "ملاحظة", Icon: StickyNote, color: "156 193 255" },
    {
      id: "hl:clear",
      label: "امسح",
      Icon: Eraser,
      color: "156 193 255",
      disabled: !pickedTouches.length,
      disabledReason: "ما في تظليل بالجزء اللي حدّدته",
    },
    { id: "hl:back", label: "رجوع", Icon: Undo2, color: "156 193 255" },
  ];
  const items: RadialItem[] =
    ringMode === "highlight"
      ? highlightRing
      : ringMode === "language"
        ? languageItems(explanation.value)
        : [
            ...BOOK_RING.map((action) => {
              const item =
                action === "explain" && !picked?.reply ? TRANSLATE_ITEM : actionItem(action);
              return {
                ...item,
                disabled:
                  item === TRANSLATE_ITEM
                    ? !picked || !canTranslate(picked.quote)
                    : !actions.includes(action) || (Boolean(making) && action === "make_cards"),
                disabledReason:
                  making && action === "make_cards"
                    ? "استنّى لحد ما يخلص تجهيز التدريب الحالي"
                    : kind === "too_long" && item !== TRANSLATE_ITEM && !actions.includes(action)
                      ? "التحديد كبير على هاد. حدّد جملة أو فقرة قصيرة"
                      : (BOOK_REASONS[item.id] ?? "حدّد كلمة أو جملة من الصفحة"),
              };
            }),
            highlightItem,
          ];

  const busy = answers.some((a) => a.state === "loading") || Boolean(making);
  const orbState: OrbState = busy ? "busy" : picked ? "armed" : "idle";

  // ---- moving between pages --------------------------------------------------------------------
  // The book's own direction: from its manifest, else from its language.
  const rtlBook = manifest ? manifest.dir === "rtl" : /^(ar|fa|ur|he)/.test(book.language);
  // The page number in the middle of the page while flipping fast (from the 2nd quick turn).
  const [toast, setToast] = useState(false);
  const toastTimer = useRef(0);
  const go = useCallback(
    (next: number) => {
      const target = clampPage(next, total);
      if (target === pageNow.current) return;
      const now = Date.now();
      const quick = turns.current.length > 0 && now - turns.current[turns.current.length - 1] < 400;
      turns.current = [...turns.current.slice(-5), now];
      if (quick) setToast(true);
      setFlipping(quick);
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(false), 600);
      // Forward comes from the right in a left-to-right book, from the left in a right-to-left one.
      const forward = target > pageNow.current ? 1 : -1;
      setMotion(rtlBook ? -forward : forward);
      setTurn((n) => n + 1);
      setPage(target);
      scroller.current?.scrollTo({ top: 0, left: 0 });
    },
    [rtlBook, total],
  );
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (menuOpenRef.current || event.altKey || event.metaKey || event.ctrlKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (target?.closest?.(".bkr-toc")) return;
      const forward = rtlBook ? "ArrowLeft" : "ArrowRight";
      const back = rtlBook ? "ArrowRight" : "ArrowLeft";
      if (event.key === forward || event.key === "PageDown") go(page + 1);
      else if (event.key === back || event.key === "PageUp") go(page - 1);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, page, rtlBook]);

  // Zooming by finger (double tap, pinch) stays off until it is tried on a real iPad: switched on
  // per browser with localStorage "uzyra-book-gesture-zoom" = "1".
  const [fingerZoom, setFingerZoom] = useState(false);
  useEffect(() => setFingerZoom(readStore(ZOOM_KEY) === "1"), []);
  // Touch: a swipe across the page or a tap on its outer edges turns it (selection always wins).
  const stage = useRef<HTMLDivElement | null>(null);
  useTurnGestures({
    scroller,
    stage,
    rtl: rtlBook,
    page,
    total,
    blocked: () => menuOpenRef.current,
    onTurn: go,
    layoutKey: `${wide}-${tab}`,
    zoom: { on: fingerZoom, index: zoom, levels: ZOOMS, set: setZoom },
  });
  // A page no wider than its pane leaves sideways moves to the swipe (up/down and pinch stay the
  // browser's); a zoomed, wider page scrolls sideways itself and turns only from its edge.
  const wider = pageWidth + gutter * 2 > pane.width + 1;
  // While the scrubber's card shows, the page-number toast stays away.
  const [scrubbing, setScrubbing] = useState(false);

  // ---- bookmarks, and words found by a search ---------------------------------------------------
  const marksOf = useQuery({
    queryKey: ["book-bookmarks", book.id] as const,
    queryFn: () => (onDevice ? Promise.resolve(onDevice.bookmarks()) : fetchBookmarks(book.id)),
    staleTime: Infinity,
  });
  // null: the database has no bookmarks yet (or they could not be read) — the icon stays away.
  const bookmarks = marksOf.data ?? null;
  const marked = Boolean(bookmarks?.includes(page));
  // A short ink note over the page ("انحفظت صفحة 12 · تراجع"), gone after 3.5 s.
  const [note, setNote] = useState<{ text: string; action?: [string, () => void] } | null>(null);
  const noteTimer = useRef(0);
  const say = useCallback((text: string, action?: [string, () => void], ms = 3500) => {
    window.clearTimeout(noteTimer.current);
    setNote({ text, action });
    noteTimer.current = window.setTimeout(() => setNote(null), ms);
  }, []);
  useEffect(() => () => window.clearTimeout(noteTimer.current), []);
  const toggleMark = useCallback(
    (n: number, on: boolean, quiet = false) => {
      const key = ["book-bookmarks", book.id] as const;
      const before = queryClient.getQueryData<number[] | null>(key) ?? [];
      const after = on
        ? [...new Set([...before, n])].sort((a, b) => a - b)
        : before.filter((x) => x !== n);
      queryClient.setQueryData(key, after);
      (onDevice
        ? Promise.resolve().then(() => onDevice.setBookmark(n, on))
        : setBookmark(book.id, n, on)
      ).then(
        () => {
          if (quiet) return;
          say(on ? `انحفظت صفحة ${n}` : `انشالت علامة صفحة ${n}`, [
            "تراجع",
            () => toggleMark(n, !on, true),
          ]);
        },
        () => {
          queryClient.setQueryData(key, before);
          say("ما زبطت العلامة. تأكد من النت.");
        },
      );
    },
    [book.id, onDevice, queryClient, say],
  );
  // Back where you stopped: «رجعتك لصفحة 87 · من الأول», for 4 s.
  useEffect(() => {
    if (resumed && startPage > 1) say(`رجعتك لصفحة ${startPage}`, ["من الأول", () => go(1)], 4000);
    // Once, when the reader opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Milestones: the first time past 25 / 50 / 75% and the last page of a book, the progress line
  // pulses once (kept per browser); the last page also says so.
  const [pulse, setPulse] = useState(0);
  const lastSeen = useRef(page);
  useEffect(() => {
    const was = lastSeen.current;
    lastSeen.current = page;
    if (page <= was || total < 4) return;
    const key = `uzyra-book-milestones:${book.id}`;
    let reached: number[] = [];
    try {
      const saved = JSON.parse(window.localStorage.getItem(key) ?? "[]");
      if (Array.isArray(saved)) reached = saved.filter((n) => typeof n === "number");
    } catch {
      reached = [];
    }
    const now = crossedMilestone(was, page, total, reached);
    if (now === null) return;
    try {
      window.localStorage.setItem(key, JSON.stringify([...reached, now]));
    } catch {
      /* not kept */
    }
    setPulse((n) => n + 1);
    if (now === 100) say("خلّصت الكتاب 🎉", undefined, 4000);
  }, [book.id, page, total, say]);

  // ---- «ترجم الصفحة»: the whole page in Arabic (10 Emith requests, kept on this device) ---------
  const translateFn = useEmithServerFn(bookTranslatePage);
  const [arabic, setArabic] = useState<({ page: number } & PageArabic) | null>(null);
  const [showArabic, setShowArabic] = useState(false);
  // One request per page at a time: coming back to a page while it is translated waits for it.
  const translating = useRef(new Map<number, Promise<PageTranslationResult>>());
  // A new page opens as printed; one translated before is ready behind «العربية».
  useEffect(() => {
    const kept = readTranslation(translationKey(book.id, page));
    setArabic(
      kept
        ? { page, status: "ready", blocks: kept }
        : translating.current.has(page)
          ? { page, status: "loading" }
          : null,
    );
    setShowArabic(translating.current.has(page));
  }, [book.id, page]);
  async function translatePage() {
    const onPage = page;
    const key = translationKey(book.id, onPage);
    const kept = readTranslation(key);
    if (kept) {
      setArabic({ page: onPage, status: "ready", blocks: kept });
      setShowArabic(true);
      return;
    }
    setArabic({ page: onPage, status: "loading" });
    setShowArabic(true);
    let request = translating.current.get(onPage);
    if (!request) {
      request = ownPage(onPage)
        .then((extra) => translateFn({ data: { bookId: book.id, page: onPage, ...extra } }))
        .then((result) => {
          if (result.ok) keepTranslation(key, result.blocks);
          return result;
        })
        .finally(() => translating.current.delete(onPage));
      translating.current.set(onPage, request);
    }
    let result: PageTranslationResult;
    try {
      result = await request;
    } catch {
      result = { ok: false, message: "ما زبطت الترجمة. تأكد من النت وجرّب مرة ثانية." };
    }
    // The reader moved on: the page stays kept for when they come back.
    if (pageNow.current !== onPage) return;
    if (!result.ok) {
      setArabic(null);
      setShowArabic(false);
      say(result.message, undefined, 5000);
      return;
    }
    setArabic({ page: onPage, status: "ready", blocks: result.blocks });
  }
  const arabicHere = arabic && arabic.page === page ? arabic : null;
  // Pages with words, in a book that is not already right-to-left.
  const canTranslatePage = !rtlBook && Boolean(view?.hasText && words);

  const [hit, setHit] = useState<{ page: number; terms: string[] } | null>(null);
  const jumpTo = useCallback(
    (n: number, terms?: string[]) => {
      setHit(terms?.length ? { page: n, terms } : null);
      go(n);
    },
    [go],
  );
  const [touchy, setTouchy] = useState(false);
  useEffect(
    () => setTouchy(window.matchMedia?.("(hover: none) and (pointer: coarse)").matches ?? false),
    [],
  );

  // The reader's own pace (seconds per page, kept in this browser), for "minutes left".
  const [pace, setPace] = useState<number[]>([]);
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(PACE_KEY) ?? "[]");
      if (Array.isArray(saved)) setPace(saved.filter((n) => typeof n === "number").slice(-10));
    } catch {
      /* none kept */
    }
  }, []);
  const pageSince = useRef({ page, at: Date.now() });
  useEffect(() => {
    const was = pageSince.current;
    pageSince.current = { page, at: Date.now() };
    if (was.page === page) return;
    const sample = paceSample((Date.now() - was.at) / 1000);
    if (sample === null) return;
    setPace((list) => {
      const next = [...list, sample].slice(-10);
      try {
        window.localStorage.setItem(PACE_KEY, JSON.stringify(next));
      } catch {
        /* not kept */
      }
      return next;
    });
  }, [page]);
  const leftLabel = useMemo(() => {
    if (!manifest?.outline.length) return null;
    const end = nextChapterStart(manifest.outline, page, total);
    return minutesLeftLabel(end - page, secondsPerPage(pace), end > total);
  }, [manifest, page, total, pace]);

  function submitJump(event: FormEvent) {
    event.preventDefault();
    go(Number(jump));
  }

  const failed = current.isError
    ? current.error instanceof Error && current.error.message === "missing_page"
      ? "هاي الصفحة لسا مش جاهزة."
      : "ما قدرت أفتح الصفحة. تأكد من النت."
    : "";

  const fitLabel = fit === "page" ? "على قدّ العرض" : "الصفحة كاملة";
  const PrevIcon = rtlBook ? ChevronRight : ChevronLeft;
  const NextIcon = rtlBook ? ChevronLeft : ChevronRight;
  const bookPane = (
    <div className="bkr-pane" dir="rtl">
      <BookScrubber
        bookId={book.id}
        userId={userId}
        page={page}
        total={total}
        rtl={rtlBook}
        manifest={manifest}
        onJump={go}
        onScrubbing={setScrubbing}
        marks={bookmarks ?? []}
        pulse={pulse}
      />
      <div className="relative min-h-0 flex-1">
        {/* The book's own direction, so a zoomed page starts where its lines start. */}
        <div
          ref={scroller}
          className={`bkr-scroll${wider ? "" : " is-swipe"}${fingerZoom ? " is-finger-zoom" : ""}`}
          dir={rtlBook ? "rtl" : "ltr"}
          style={{ ["--bkr-gutter" as string]: `${gutter}px` }}
        >
          <div ref={stage} className="bkr-stage">
            <BookPageView
              ref={setTextLayer}
              view={view}
              words={words}
              ratio={lastShape.current}
              width={pageWidth}
              motion={motion}
              turn={turn}
              settle={flipping}
              failed={failed}
              onRetry={() => void current.refetch()}
              found={hit && hit.page === page ? hit.terms : null}
              marks={pageMarks}
              onMark={openNote}
              marksSide={rtlBook ? "left" : "right"}
              arabic={arabicHere && showArabic ? arabicHere : null}
            />
          </div>
        </div>
        {canTranslatePage && (
          <div className="bkr-trans" dir="rtl">
            {arabicHere?.status === "ready" ? (
              <div
                className="bkr-trans-seg"
                role="group"
                aria-label="لغة الصفحة"
                data-on={showArabic ? "ar" : "original"}
              >
                <span className="bkr-trans-thumb" aria-hidden="true" />
                <button
                  type="button"
                  aria-pressed={!showArabic}
                  onClick={() => setShowArabic(false)}
                >
                  الأصل
                </button>
                <button type="button" aria-pressed={showArabic} onClick={() => setShowArabic(true)}>
                  العربية
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="bkr-trans-go"
                disabled={arabicHere?.status === "loading"}
                onClick={() => void translatePage()}
                title={`تترجم الصفحة كاملة للعربي، وتحسب ${PAGE_TRANSLATION_COST} طلبات من إيمث`}
              >
                <span className="bkr-trans-icon" aria-hidden="true">
                  {arabicHere?.status === "loading" ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Languages size={14} />
                  )}
                </span>
                <span>{arabicHere?.status === "loading" ? "عم تترجم…" : "ترجم الصفحة"}</span>
                {arabicHere?.status !== "loading" && (
                  <small>{PAGE_TRANSLATION_COST.toLocaleString("ar-EG")} طلبات</small>
                )}
              </button>
            )}
          </div>
        )}
        {note && (
          <div className="bkr-note" role="status">
            <span>{note.text}</span>
            {note.action && (
              <button
                type="button"
                onClick={() => {
                  const run = note.action?.[1];
                  setNote(null);
                  run?.();
                }}
              >
                {note.action[0]}
              </button>
            )}
          </div>
        )}
        {toast && !scrubbing && (
          <p className="bkr-toast" aria-hidden="true">
            {page} / {total}
          </p>
        )}
        {tip && view?.hasText && !scrubbing && !(arabicHere && showArabic) && (
          <div className="bkr-tip" role="note">
            <p>
              حدّد أي كلمة أو جملة بإصبعك أو بالماوس، وبعدين اكبس على الدائرة.
              {touchy && " اسحب الصفحة أو اكبس على طرفها لتقلب."}
            </p>
            <button
              type="button"
              aria-label="سكّر التلميح"
              onClick={() => {
                setTip(false);
                writeStore(TIP_KEY, "1");
              }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <nav className="bkr-bar" aria-label="الصفحات">
        <div className="bkr-dock">
          <div className="bkr-turn" dir={rtlBook ? "rtl" : "ltr"}>
            <button
              type="button"
              className="bkr-btn"
              disabled={page <= 1}
              onClick={() => go(page - 1)}
              aria-label="الصفحة السابقة"
            >
              <PrevIcon size={18} aria-hidden="true" />
              <span className="bkr-label">السابقة</span>
            </button>
            <form onSubmit={submitJump} className="bkr-jump" dir="rtl">
              <label className="sr-only" htmlFor="bkr-page">
                رقم الصفحة
              </label>
              <span className="bkr-label" aria-hidden="true">
                صفحة
              </span>
              <input
                id="bkr-page"
                inputMode="numeric"
                enterKeyHint="go"
                value={jump}
                onChange={(event) => setJump(event.target.value.replace(/\D/g, "").slice(0, 4))}
                onFocus={(event) => event.target.select()}
                onBlur={() => setJump(String(page))}
              />
              <span>من {total}</span>
              {leftLabel && <span className="bkr-left">· {leftLabel}</span>}
            </form>
            <button
              type="button"
              className="bkr-btn is-primary"
              disabled={page >= total}
              onClick={() => go(page + 1)}
              aria-label="الصفحة التالية"
            >
              <span className="bkr-label">التالية</span>
              <NextIcon size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="bkr-tools" role="group" aria-label="أدوات الصفحة">
            <BookPanel
              bookId={book.id}
              userId={userId}
              manifest={manifest}
              page={page}
              onJump={jumpTo}
              left={leftLabel}
              bookmarks={bookmarks}
              onUnmark={(n) => toggleMark(n, false)}
              search={source ? source.search : undefined}
              highlights={highlightsOf.data === undefined ? [] : highlightsOf.data}
              onNote={(h) => {
                if (h.page !== page) jumpTo(h.page);
                openNote(h.id);
              }}
              notebookLink={!onDevice}
            />
            {bookmarks !== null && (
              <button
                type="button"
                className={`bkr-icon${marked ? " is-on" : ""}`}
                aria-pressed={marked}
                aria-label={marked ? `شيل علامة صفحة ${page}` : `علّم صفحة ${page}`}
                title={marked ? "شيل العلامة" : "علّم هالصفحة"}
                onClick={() => toggleMark(page, !marked)}
              >
                <Bookmark size={17} aria-hidden="true" fill={marked ? "currentColor" : "none"} />
              </button>
            )}
            <button
              type="button"
              className="bkr-icon"
              aria-label={fitLabel}
              title={fitLabel}
              onClick={() => {
                const next = fit === "page" ? "width" : "page";
                setFit(next);
                setZoom(0);
                writeStore(FIT_KEY, next);
              }}
            >
              {fit === "page" ? (
                <MoveHorizontal size={17} aria-hidden="true" />
              ) : (
                <Maximize2 size={16} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="bkr-icon"
              aria-label="صغّر"
              title="صغّر"
              disabled={zoom === 0}
              onClick={() => setZoom((z) => Math.max(0, z - 1))}
            >
              <ZoomOut size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="bkr-icon"
              aria-label="كبّر"
              title="كبّر"
              disabled={zoom === ZOOMS.length - 1}
              onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))}
            >
              <ZoomIn size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      </nav>
    </div>
  );

  const hint = "حدّد كلمة أو جملة من الصفحة، وبعدين اكبس على الدائرة.";
  const ritaPane = (
    <div
      ref={setRitaBox}
      className="st-reply-pane relative flex h-full min-h-0 flex-col bg-white"
      dir="rtl"
    >
      <BookRitaColumn
        answers={answers}
        hint={hint}
        onRetry={(answer) => {
          const found = answers.find((a) => a.id === answer.id);
          if (found) void ask(found.action, found.full, found.page, found.id, found.reply);
        }}
      />
    </div>
  );

  const meta = useMemo(
    () =>
      [`صفحة ${picked?.page ?? page}`, kind ? KIND_LABEL[kind] : ""].filter(Boolean).join(" · "),
    [kind, page, picked?.page],
  );

  return (
    <div
      className="edith-premium bkr-shell flex h-[100dvh] flex-col bg-white text-[var(--pp-ink)]"
      dir="rtl"
    >
      <header className="st-top">
        <Link to="/books" className="st-top-btn" aria-label="رجوع للمكتبة">
          <ArrowRight size={15} aria-hidden="true" />
          <span className="hidden sm:inline">المكتبة</span>
        </Link>
        <h1 className="sr-only">{book.title}</h1>
        {/* The design makes every h1 a 48px display title, so the visible name is a small line. */}
        <p className="bkr-title" dir="auto" aria-hidden="true">
          {book.title}
        </p>
        {practiceView && (
          <button type="button" className="st-top-btn is-soft !h-11" onClick={openWindow}>
            {making ? "جاري تجهيز التدريب…" : "آخر تدريب"}
          </button>
        )}
        <ReadRing page={page} total={total} />
      </header>

      <div ref={work} className="st-work relative flex min-h-0 flex-1 flex-col">
        {wide ? (
          <Group
            orientation="horizontal"
            dir="ltr"
            className="st-split min-h-0 flex-1"
            defaultLayout={split}
            resizeTargetMinimumSize={{ coarse: 40, fine: 16 }}
            onLayoutChanged={(layout) => {
              try {
                window.localStorage.setItem(SPLIT_KEY, JSON.stringify(layout));
              } catch {
                /* storage can be blocked; the divider still works */
              }
            }}
          >
            <Panel id="rita" defaultSize="40" minSize={300}>
              {ritaPane}
            </Panel>
            <Separator className="st-divider" aria-label="غيّر عرض الكتاب ويوزيوا">
              <span className="st-grip" aria-hidden="true" />
            </Separator>
            <Panel id="book" defaultSize="60" minSize={340}>
              {bookPane}
            </Panel>
          </Group>
        ) : (
          <>
            <div role="tablist" aria-label="الكتاب ويوزيوا" className="bkr-switch">
              {(
                [
                  ["book", "الكتاب"],
                  ["rita", busy ? "يوزيوا بتكتب…" : "يوزيوا"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  onClick={() => setTab(value)}
                  className="bkr-switch-btn"
                >
                  {label}
                </button>
              ))}
            </div>
            {/* Both stay mounted so the reading place and the answers are kept. */}
            <div className={`min-h-0 flex-1 ${tab === "book" ? "" : "hidden"}`}>{bookPane}</div>
            <div className={`min-h-0 flex-1 ${tab === "rita" ? "" : "hidden"}`}>{ritaPane}</div>
          </>
        )}
        <FloatingOrb
          ref={orbButton}
          state={orbState}
          tone={picked?.reply ? "reply" : undefined}
          position={orb}
          onMove={moveOrb}
          open={menuOpen}
          onPress={(viaKey) => {
            setPhrase(null);
            setOpenedByKey(viaKey);
            setMenuOpen((open) => !open);
          }}
          onHoldStart={() => {
            setPhrase(null);
            setOpenedByKey(false);
            setMenuOpen(true);
          }}
          onHoldMove={(x, y, from) => radial.current?.hover(x, y, from)}
          onHoldEnd={(x, y, from) => radial.current?.release(x, y, from)}
          moving={movingOrb}
          onStopMoving={() => setMovingOrb(false)}
          label={picked ? "شو بدك نعمل بالتحديد؟" : "حدّد جزء من الصفحة"}
        />
        <RadialMenu
          ref={radial}
          open={menuOpen}
          tone={picked?.reply && ringMode === "main" ? "reply" : undefined}
          containerRef={work}
          orbRef={orbButton}
          orbKey={`${orb.x.toFixed(3)},${orb.y.toFixed(3)},${wide ? "w" : "n"},${tab}`}
          items={items}
          quote={picked?.quote ?? ""}
          meta={meta}
          hasSelection={Boolean(picked) && ringMode !== "language"}
          selectionHint={
            ringMode !== "main" || !kind
              ? undefined
              : kind === "sentence" || kind === "rule" || kind === "multi_block"
                ? "للمعنى والنطق، حدّد كلمة أو عبارة قصيرة."
                : undefined
          }
          hint={
            ringMode === "language" ? `يوزيوا بتشرح بـ: ${LANGUAGE_NAMES[explanation.value]}` : hint
          }
          canReport={false}
          onLanguage={ringMode === "main" ? () => setRingMode("language") : undefined}
          busy={false}
          sound={sound}
          autoFocus={openedByKey}
          onToggleSound={() => {
            setSoundOn(!sound);
            setSound(!sound);
          }}
          onPick={ringPick}
          onReport={() => undefined}
          onClear={() => {
            document.getSelection()?.removeAllRanges();
            keepPicked(null);
          }}
          onMoveOrb={() => {
            setMenuOpen(false);
            setMovingOrb(true);
          }}
          onPinOrb={() => moveOrb(snapToEdge(orb))}
          onResetOrb={() => moveOrb(DEFAULT_ORB)}
          onClose={() => setMenuOpen(false)}
        />
        {movingOrb && (
          <p
            role="status"
            className="absolute inset-x-3 top-3 z-30 rounded-xl bg-[var(--pp-ink)] px-3 py-2 text-center text-[13px] text-white"
          >
            حرّك الدائرة بالأسهم (Shift أسرع)، وEnter أو Esc لما تخلص.
          </p>
        )}
        {noteSheet && (
          <HighlightNote
            quote={noteSheet.quote}
            color={noteSheet.color}
            note={noteSheet.note}
            saved={"id" in noteSheet.target}
            onClose={() => setNoteSheet(null)}
            onDelete={() => {
              const target = noteSheet.target;
              const h = "id" in target ? highlights.find((x) => x.id === target.id) : undefined;
              if (h) removeHighlights([h]);
              setNoteSheet(null);
            }}
            onSave={(text, color) => {
              const target = noteSheet.target;
              writeStore(COLOR_KEY, color);
              if ("id" in target) {
                const h = highlights.find((x) => x.id === target.id);
                const patch: { note?: string | null; color?: HighlightColor } = {};
                if ((h?.note ?? "") !== text.trim()) patch.note = text;
                if (h?.color !== color) patch.color = color;
                if (Object.keys(patch).length) changeHighlight(target.id, patch);
              } else {
                saveHighlight({
                  page: target.page,
                  start: target.plan.start,
                  end: target.plan.end,
                  quote: target.quote,
                  color,
                  note: text,
                  replace: target.plan.replace,
                });
              }
              setNoteSheet(null);
            }}
          />
        )}
        {phrase && (
          <PhraseDialog
            key={`${phrase.text}\n${phrase.context}`}
            phrase={phrase.text}
            context={phrase.context}
            onReady={() => playVoiceLine(phrase.cue)}
            compact
            onClose={() => {
              setPhrase(null);
              orbButton.current?.focus({ preventScroll: true });
            }}
          />
        )}
        {win && practiceView && (
          <FloatingWindow
            title={practiceTitle(practiceView)}
            variant="practice"
            place="book-practice"
            origin={win.at}
            shown={win.shown}
            revealSignal={win.reveal}
            tabLabel="أظهر نافذة البطاقات"
            onHidden={() => {
              setWin((current) => current && { ...current, shown: false });
              orbButton.current?.focus({ preventScroll: true });
            }}
          >
            <div className="edith-premium st-practice-window" dir="rtl">
              <p className="st-practice-window-note">{BOOK_PRACTICE_NOTE}</p>
              <StudyPracticeBody
                key={practiceView.id}
                view={practiceView}
                onRetry={() => {
                  if (lastPractice.current) void practice(lastPractice.current.action, true);
                }}
                onSwitch={(action) => void practice(action, true)}
                onStyle={(style) => void practice("make_cards", true, style)}
                onClose={() => {
                  setWin(null);
                  orbButton.current?.focus({ preventScroll: true });
                }}
              />
            </div>
          </FloatingWindow>
        )}
        {win && !win.shown && practiceView && (
          <WindowDots
            title={practiceTitle(practiceView)}
            onShow={() => setWin((current) => current && { ...current, shown: true })}
            onClose={() => setWin(null)}
          />
        )}
      </div>
    </div>
  );
}

/** How far into the book, as a small ring and a percentage at the end of the top bar. The
 *  progress line under the bar is the slider; this is only a reading of it. */
function ReadRing({ page, total }: { page: number; total: number }) {
  const share = total > 0 ? Math.min(1, Math.max(0, page / total)) : 0;
  const around = 2 * Math.PI * 9;
  return (
    <span className="bkr-ring" aria-hidden="true">
      <svg viewBox="0 0 22 22">
        <circle className="bkr-ring-track" cx="11" cy="11" r="9" />
        <circle
          className="bkr-ring-fill"
          cx="11"
          cy="11"
          r="9"
          strokeDasharray={around}
          strokeDashoffset={around * (1 - share)}
        />
      </svg>
      {Math.round(share * 100)}%
    </span>
  );
}
