// Highlights and notes in the book reader («ظلّل» on the circle, «دفتري» in the panel): the pure
// parts, tested with node (book-highlights.test.ts).
//
// A highlight is placed by where it starts and ends in the page's selectable text: its pieces'
// words one after another, exactly as the reader's text layer has them (layerText), so a place
// maps straight back to the words on screen. Its words are kept too (with the page's own spaces),
// to show in «دفتري» and to find it again if a page's text ever changes.
import { matchForm, pageQuote } from "./books-reader.ts";

export const HIGHLIGHT_COLORS = ["yellow", "green", "blue", "pink"] as const;
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number];

export const HIGHLIGHT_COLOR_NAMES: Record<HighlightColor, string> = {
  yellow: "أصفر",
  green: "أخضر",
  blue: "أزرق",
  pink: "وردي",
};

/** The same limits as the database's (supabase/migrations/…_books_reader_highlights.sql). */
export const HIGHLIGHT_LIMITS = { quote: 5000, span: 6000, note: 2000, perBook: 2000 } as const;

export type Highlight = {
  id: string;
  bookId: string;
  page: number;
  /** Where it starts and ends in the page's layer text (end not included). */
  start: number;
  end: number;
  quote: string;
  color: HighlightColor;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};

export function isHighlightColor(value: unknown): value is HighlightColor {
  return (HIGHLIGHT_COLORS as readonly unknown[]).includes(value);
}

/** The page's selectable text as its text layer has it: each piece's words, one after another. */
export function layerText(runs: readonly (readonly [string, ...unknown[]])[]): string {
  return runs.map((run) => run[0]).join("");
}

/** The words of [start, end) with the page's own spaces (the layer joins pieces without them). */
export function quoteAt(layer: string, start: number, end: number, pageText: string): string {
  const raw = layer.slice(start, end);
  return pageQuote(raw, pageText, 0)?.quote ?? raw.replace(/\s+/g, " ").trim();
}

/** The reader's highlights on `page` that share at least one letter with [start, end). */
export function overlapping(
  list: readonly Highlight[],
  page: number,
  start: number,
  end: number,
): Highlight[] {
  return list.filter((h) => h.page === page && h.start < end && start < h.end);
}

/** The one highlight that holds all of [start, end), if any (selecting inside a highlight). */
export function holding(
  list: readonly Highlight[],
  page: number,
  start: number,
  end: number,
): Highlight | null {
  const over = overlapping(list, page, start, end);
  return over.length === 1 && over[0].start <= start && end <= over[0].end ? over[0] : null;
}

/** Several notes as one: each once, in order, at most the note limit. */
export function joinNotes(notes: readonly (string | null | undefined)[]): string | null {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const note of notes) {
    const text = (note ?? "").trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    kept.push(text);
  }
  const joined = kept.join("\n\n").slice(0, HIGHLIGHT_LIMITS.note).trim();
  return joined || null;
}

export type HighlightPlan = {
  start: number;
  end: number;
  /** The reader's highlights the new one replaces (it covers or touches them). */
  replace: string[];
  /** Their notes, joined. */
  note: string | null;
  /** The highlight selected inside of, when there is one (its colour is the one shown as chosen). */
  inside: Highlight | null;
};

/**
 * What highlighting [start, end) on `page` does: inside one highlight, that whole highlight (a new
 * colour or note for it); otherwise one highlight over the selection and every highlight it
 * touches, joined, so highlights never overlap.
 */
export function planHighlight(
  list: readonly Highlight[],
  page: number,
  start: number,
  end: number,
): HighlightPlan {
  const inside = holding(list, page, start, end);
  if (inside)
    return {
      start: inside.start,
      end: inside.end,
      replace: [inside.id],
      note: inside.note,
      inside,
    };
  const over = overlapping(list, page, start, end).sort((a, b) => a.start - b.start);
  return {
    start: Math.min(start, ...over.map((h) => h.start)),
    end: Math.max(end, ...over.map((h) => h.end)),
    replace: over.map((h) => h.id),
    note: joinNotes(over.map((h) => h.note)),
    inside: null,
  };
}

/** Why a selection cannot be highlighted (too long), or null. */
export function highlightProblem(start: number, end: number, quote: string): string | null {
  if (end <= start || !quote.trim()) return "حدّد كلمة أو جملة من الصفحة.";
  if (end - start > HIGHLIGHT_LIMITS.span || quote.length > HIGHLIGHT_LIMITS.quote)
    return "التحديد كبير. ظلّل فقرة أو فقرتين بكل مرة.";
  return null;
}

/**
 * Where a saved highlight is in the page's layer text now: its own place while the words there are
 * still its words, else the place of its words nearest to where it was; null when they are gone.
 */
export function placeOnPage(
  layer: string,
  h: Pick<Highlight, "start" | "end" | "quote">,
): { start: number; end: number } | null {
  const wanted = matchForm(h.quote);
  if (!wanted) return null;
  if (h.end <= layer.length && matchForm(layer.slice(h.start, h.end)) === wanted)
    return { start: h.start, end: h.end };
  const positions: number[] = [];
  let compact = "";
  for (let i = 0; i < layer.length; i++) {
    const piece = matchForm(layer[i]);
    for (let k = 0; k < piece.length; k++) positions.push(i);
    compact += piece;
  }
  let best: { start: number; end: number } | null = null;
  for (let at = compact.indexOf(wanted); at >= 0; at = compact.indexOf(wanted, at + 1)) {
    const start = positions[at];
    const end = positions[at + wanted.length - 1] + 1;
    if (!best || Math.abs(start - h.start) < Math.abs(best.start - h.start)) best = { start, end };
  }
  return best;
}

/** «دفتري» for one book: by page, then by place on the page. */
export function inBookOrder(list: readonly Highlight[]): Highlight[] {
  return [...list].sort((a, b) => a.page - b.page || a.start - b.start);
}

/** The text a database refusal stands for, in the reader's words. */
export function highlightErrorText(message: string | undefined): string {
  if (message && /book_highlights_full/.test(message))
    return `وصلت للحد: ${HIGHLIGHT_LIMITS.perBook} تظليل بهاد الكتاب. امسح شي قديم من «دفتري».`;
  return "ما زبط الحفظ. جرّب كمان مرة.";
}
