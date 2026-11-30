// Where the reader's highlights are kept: a library book's on their account (book_highlights, their
// own rows only), a reader's own private book's on this device (like its bookmarks; nothing about
// those books goes to the server). Both behave the same to the reader (HighlightStore).
import { supabase } from "@/integrations/supabase/legacy-client";
import {
  HIGHLIGHT_LIMITS,
  isHighlightColor,
  type Highlight,
  type HighlightColor,
} from "@/lib/book-highlights";

type DbError = { code?: string; message?: string };
type Builder = PromiseLike<{ data: unknown; error: DbError | null }> & {
  select(cols: string): Builder;
  eq(col: string, value: unknown): Builder;
  in(col: string, values: readonly unknown[]): Builder;
  order(col: string, options?: { ascending?: boolean }): Builder;
  limit(n: number): Builder;
  update(patch: Record<string, unknown>): Builder;
  delete(): Builder;
};
const table = (name: string) =>
  (supabase.from as unknown as (n: string) => Builder).call(supabase, name);
const rpc = (fn: string, args: Record<string, unknown>) =>
  (
    supabase.rpc as unknown as (
      f: string,
      a: Record<string, unknown>,
    ) => PromiseLike<{ data: unknown; error: DbError | null }>
  ).call(supabase, fn, args);

/** True when the database does not have highlights yet (the migration is not applied). */
function notThereYet(error: DbError | null): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST202" ||
    error.code === "PGRST205" ||
    error.code === "42883" ||
    error.code === "42P01" ||
    /does not exist|could not find/i.test(error.message ?? "")
  );
}

export class HighlightError extends Error {}

const COLUMNS = "id, book_id, page, start_at, end_at, quote, color, note, created_at, updated_at";

/** A saved row as the reader uses it (null when it is not a highlight). */
export function fromRow(row: unknown): Highlight | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const page = Number(r.page);
  const start = Number(r.start_at);
  const end = Number(r.end_at);
  if (typeof r.id !== "string" || !Number.isInteger(page) || !(end > start) || start < 0)
    return null;
  return {
    id: r.id,
    bookId: String(r.book_id ?? ""),
    page,
    start,
    end,
    quote: String(r.quote ?? ""),
    color: isHighlightColor(r.color) ? r.color : "yellow",
    note: typeof r.note === "string" && r.note.trim() ? r.note : null,
    createdAt: String(r.created_at ?? ""),
    updatedAt: String(r.updated_at ?? r.created_at ?? ""),
  };
}

export type NewHighlight = {
  page: number;
  start: number;
  end: number;
  quote: string;
  color: HighlightColor;
  note: string | null;
  /** The reader's own highlights this one replaces. */
  replace: string[];
};

export type HighlightStore = {
  /** "server" (the reader's account) or "device" (a private book's, on this device). */
  where: "server" | "device";
  /** Every highlight in the book; null before the database has highlights. */
  list(): Promise<Highlight[] | null>;
  put(input: NewHighlight): Promise<Highlight>;
  update(id: string, patch: { note?: string | null; color?: HighlightColor }): Promise<void>;
  remove(ids: readonly string[]): Promise<void>;
};

/** A highlight shown before it is saved has a "tmp-" id: the server never knows it. */
const saved = (id: string) => !id.startsWith("tmp-");

const clean = (note: string | null | undefined) => {
  const text = (note ?? "").trim().slice(0, HIGHLIGHT_LIMITS.note);
  return text || null;
};

/** A library book's highlights, on the reader's account. */
export function serverHighlights(bookId: string): HighlightStore {
  return {
    where: "server",
    async list() {
      const { data, error } = await table("book_highlights")
        .select(COLUMNS)
        .eq("book_id", bookId)
        .order("page")
        .limit(HIGHLIGHT_LIMITS.perBook);
      if (notThereYet(error)) return null;
      if (error) throw new HighlightError(error.message ?? "highlights");
      return (Array.isArray(data) ? data : [])
        .map(fromRow)
        .filter((h): h is Highlight => Boolean(h));
    },
    async put(input) {
      const { data, error } = await rpc("book_highlights_put", {
        p_book: bookId,
        p_page: input.page,
        p_start: input.start,
        p_end: input.end,
        p_quote: input.quote.slice(0, HIGHLIGHT_LIMITS.quote),
        p_color: input.color,
        p_note: clean(input.note),
        p_replace: input.replace.filter(saved),
      });
      if (error) throw new HighlightError(error.message ?? "highlight");
      const row = fromRow(Array.isArray(data) ? data[0] : data);
      if (!row) throw new HighlightError("highlight");
      return row;
    },
    async update(id, patch) {
      if (!saved(id)) return;
      const change: Record<string, unknown> = {};
      if ("note" in patch) change.note = clean(patch.note);
      if (patch.color) change.color = patch.color;
      const { error } = await table("book_highlights").update(change).eq("id", id);
      if (error) throw new HighlightError(error.message ?? "highlight");
    },
    async remove(ids) {
      const known = ids.filter(saved);
      if (!known.length) return;
      const { error } = await table("book_highlights").delete().in("id", known);
      if (error) throw new HighlightError(error.message ?? "highlight");
    },
  };
}

/** Where a private book's highlights are kept on this device. */
export function deviceHighlightsKey(bookId: string) {
  return `uzyra-my-book-highlights:${bookId}`;
}

function readDevice(bookId: string): Highlight[] {
  try {
    const saved = JSON.parse(window.localStorage.getItem(deviceHighlightsKey(bookId)) ?? "[]");
    return (Array.isArray(saved) ? saved : [])
      .map((row) =>
        fromRow(
          row && typeof row === "object"
            ? {
                ...row,
                book_id: bookId,
                start_at: (row as Highlight).start,
                end_at: (row as Highlight).end,
                created_at: (row as Highlight).createdAt,
                updated_at: (row as Highlight).updatedAt,
              }
            : null,
        ),
      )
      .filter((h): h is Highlight => Boolean(h));
  } catch {
    return [];
  }
}

function writeDevice(bookId: string, list: readonly Highlight[]) {
  try {
    window.localStorage.setItem(deviceHighlightsKey(bookId), JSON.stringify(list));
  } catch {
    throw new HighlightError("ما في مكان على الجهاز لحفظ التظليل.");
  }
}

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** A reader's own private book's highlights, on this device only. */
export function deviceHighlights(bookId: string): HighlightStore {
  return {
    where: "device",
    async list() {
      return readDevice(bookId);
    },
    async put(input) {
      const now = new Date().toISOString();
      const all = readDevice(bookId);
      const gone = all.filter((h) => input.replace.includes(h.id) && h.page === input.page);
      const kept = all.filter((h) => !gone.includes(h));
      if (kept.length >= HIGHLIGHT_LIMITS.perBook) throw new HighlightError("book_highlights_full");
      const saved: Highlight = {
        id: newId(),
        bookId,
        page: input.page,
        start: input.start,
        end: input.end,
        quote: input.quote.slice(0, HIGHLIGHT_LIMITS.quote),
        color: input.color,
        note: clean(input.note),
        createdAt: gone.map((h) => h.createdAt).sort()[0] ?? now,
        updatedAt: now,
      };
      writeDevice(bookId, [...kept, saved]);
      return saved;
    },
    async update(id, patch) {
      const now = new Date().toISOString();
      writeDevice(
        bookId,
        readDevice(bookId).map((h) =>
          h.id === id
            ? {
                ...h,
                ...("note" in patch ? { note: clean(patch.note) } : {}),
                ...(patch.color ? { color: patch.color } : {}),
                updatedAt: now,
              }
            : h,
        ),
      );
    },
    async remove(ids) {
      writeDevice(
        bookId,
        readDevice(bookId).filter((h) => !ids.includes(h.id)),
      );
    },
  };
}

/** A highlight in «دفتري» for all books: with its book. */
export type NotebookEntry = Highlight & {
  book: { id: string; title: string; author: string | null; coverPath: string | null } | null;
};

/** Every library highlight of the reader, newest first (null before the migration). */
export async function fetchNotebook(limit = 1000): Promise<NotebookEntry[] | null> {
  const { data, error } = await table("book_highlights")
    .select(`${COLUMNS}, books(id, title, author, cover_path)`)
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (notThereYet(error)) return null;
  if (error) throw new HighlightError(error.message ?? "notebook");
  return (Array.isArray(data) ? data : []).flatMap((row) => {
    const h = fromRow(row);
    if (!h) return [];
    const b = (row as { books?: Record<string, unknown> | null }).books;
    return [
      {
        ...h,
        book:
          b && typeof b.id === "string"
            ? {
                id: b.id,
                title: String(b.title ?? ""),
                author: typeof b.author === "string" ? b.author : null,
                coverPath: typeof b.cover_path === "string" ? b.cover_path : null,
              }
            : null,
      },
    ];
  });
}

/** The private books on this device that have highlights, with their highlights. */
export function deviceNotebook(bookIds: readonly string[]): Map<string, Highlight[]> {
  const out = new Map<string, Highlight[]>();
  for (const id of bookIds) {
    const list = readDevice(id);
    if (list.length) out.set(id, list);
  }
  return out;
}
