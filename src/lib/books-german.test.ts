// The German shelf (20 graded readers, A1 to B1): the data, the PDFs and covers the site serves,
// and the migration built from it.
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import {
  BOOK_LEVELS,
  CATEGORY_COLOR_KEYS,
  CATEGORY_ICONS,
  isSiteCover,
  searchText,
} from "./books.ts";
import { isSiteBookFile } from "./starter-book-files.ts";
import {
  buildGermanBooksSql,
  coverPathOf,
  DATA_FILE,
  filePathOf,
  MIGRATION_FILE,
} from "../../scripts/build-german-books-sql.mjs";

type Entry = {
  slug: string;
  title: string;
  alt_title: string;
  author: string;
  year: number | null;
  pages: number;
  level: string;
  category: string;
  description: string;
};
const data = JSON.parse(readFileSync(DATA_FILE, "utf8")) as {
  categories: { key: string; name_ar: string; name_en: string; color: string; icon: string }[];
  books: Entry[];
};
const books = data.books;
const root = new URL("../../", import.meta.url);
const english = JSON.parse(
  readFileSync(new URL("supabase/starter-books/books.json", root), "utf8"),
) as { categories: { name_ar: string; name_en: string }[]; books: { slug: string }[] };

test("twenty German books, each with what the page needs", () => {
  assert.equal(books.length, 20);
  const keys = new Set(data.categories.map((c) => c.key));
  assert.equal(new Set(books.map((b) => b.slug)).size, 20, "slugs are unique");
  assert.equal(new Set(books.map((b) => searchText(`${b.title} ${b.author}`))).size, 20);
  for (const b of books) {
    assert.ok(keys.has(b.category), `${b.slug}: a known category`);
    assert.ok(/^de-[a-z0-9-]+$/.test(b.slug), `${b.slug}: a plain slug starting de-`);
    assert.ok(b.title.length >= 1 && b.title.length <= 200, `${b.slug}: title length`);
    assert.ok(b.author.length >= 1 && b.author.length <= 160, `${b.slug}: author length`);
    assert.ok(b.alt_title.length >= 1 && b.alt_title.length <= 200, `${b.slug}: alt title`);
    assert.ok(BOOK_LEVELS.includes(b.level as never), `${b.slug}: a CEFR level`);
    assert.ok(
      b.description.length >= 120 && b.description.length <= 1200,
      `${b.slug}: description length ${b.description.length}`,
    );
    assert.ok(b.pages >= 1 && b.pages <= 5000, `${b.slug}: pages`);
    assert.ok(b.year === null || (b.year >= -3000 && b.year <= 2100), `${b.slug}: year`);
  }
  for (const c of data.categories) {
    assert.ok(CATEGORY_COLOR_KEYS.includes(c.color as never), `${c.key}: colour`);
    assert.ok(CATEGORY_ICONS.includes(c.icon as never), `${c.key}: icon`);
    assert.ok(c.name_ar.length <= 60 && c.name_en.length <= 60, `${c.key}: name length`);
    assert.ok(
      books.some((b) => b.category === c.key),
      `${c.key}: has books`,
    );
  }
});

test("no slug is shared with the English shelf, whose files sit in the same folder", () => {
  const taken = new Set(english.books.map((b) => b.slug));
  for (const b of books) assert.ok(!taken.has(b.slug), b.slug);
});

test("the shelf suits learners: mostly A1 and A2, and mostly stories", () => {
  const at = (level: string) => books.filter((b) => b.level === level).length;
  assert.ok(at("A1") >= 4, "some very easy books");
  assert.ok(at("A1") + at("A2") >= 12, "most are for beginners");
  assert.ok(books.every((b) => ["A1", "A2", "B1"].includes(b.level)));
  const stories = books.filter((b) => b.category !== "wisdom").length;
  assert.ok(stories >= 18, "nearly all are stories");
});

test("the categories it shares with the English shelf have the same names", () => {
  const known = new Map(english.categories.map((c) => [c.name_en, c.name_ar]));
  for (const c of data.categories)
    if (known.has(c.name_en)) assert.equal(c.name_ar, known.get(c.name_en), c.key);
});

test("every book has its PDF in the site, opened as it is", () => {
  let total = 0;
  for (const b of books) {
    const path = filePathOf(b.slug);
    assert.ok(isSiteBookFile(path), `${b.slug}: ${path} is a site file`);
    const file = new URL(`public${path}`, root);
    assert.ok(existsSync(file), `${b.slug}: ${path} exists`);
    assert.equal(readFileSync(file).subarray(0, 5).toString(), "%PDF-", b.slug);
    const size = statSync(file).size;
    assert.ok(size > 20_000 && size < 1024 * 1024, `${b.slug}: ${size} bytes`);
    total += size;
  }
  assert.ok(total < 5 * 1024 * 1024, "the shelf stays light");
});

test("every book has a real WebP cover the page can show", () => {
  for (const b of books) {
    const path = coverPathOf(b.slug);
    assert.ok(isSiteCover(path), `${b.slug}: ${path} is a site cover`);
    const file = new URL(`public${path}`, root);
    assert.ok(existsSync(file), `${b.slug}: ${path} exists`);
    const bytes = readFileSync(file);
    assert.equal(bytes.subarray(0, 4).toString(), "RIFF", `${b.slug}: a RIFF container`);
    assert.equal(bytes.subarray(8, 12).toString(), "WEBP", `${b.slug}: WebP`);
    assert.ok(statSync(file).size <= 200 * 1024, `${b.slug}: a light cover`);
  }
});

test("the migration is the one the data builds (run scripts/build-german-books-sql.mjs)", () => {
  assert.equal(readFileSync(MIGRATION_FILE, "utf8"), buildGermanBooksSql(data));
});

test("the migration only adds German books: no deletes, no schema changes, no timers", () => {
  const sql = readFileSync(MIGRATION_FILE, "utf8").replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /\b(delete|drop|truncate|alter|update)\b/i);
  assert.doesNotMatch(sql, /\bcron\b|pg_sleep|http_post/i);
  assert.match(sql, /book_key\(x\.title\) = public\.book_key\(b->>'title'\)/);
  assert.match(sql, /'de',\n/);
  assert.match(sql, /'published',\n\s+true,/);
});
