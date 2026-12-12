import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import test from "node:test";
import {
  isSiteBookFile,
  plainKey,
  STARTER_FILES,
  starterFileUrl,
  starterRows,
} from "./starter-book-files.ts";

const root = new URL("../../", import.meta.url);
const data = JSON.parse(
  readFileSync(new URL("supabase/starter-books/books.json", root), "utf8"),
) as { books: { slug: string; title: string; author: string }[] };

const german = JSON.parse(
  readFileSync(new URL("supabase/german-books/books.json", root), "utf8"),
) as { books: { slug: string }[] };

test("every free starter book has its whole PDF in the site, and nothing else is there", () => {
  const dir = new URL("public/starter-books/", root);
  // The German shelf's PDFs live here too (src/lib/books-german.test.ts checks them).
  const files = readdirSync(dir).sort();
  assert.deepEqual(
    files,
    [...STARTER_FILES.map((f) => f.slug), ...german.books.map((b) => b.slug)]
      .map((slug) => `${slug}.pdf`)
      .sort(),
  );
  let total = 0;
  for (const f of STARTER_FILES) {
    const path = new URL(`public${starterFileUrl(f.slug)}`, root);
    const head = readFileSync(path).subarray(0, 5).toString();
    assert.equal(head, "%PDF-", f.slug);
    const size = statSync(path).size;
    assert.ok(size > 200_000, `${f.slug} is a whole book (${size} bytes)`);
    total += size;
  }
  assert.ok(total < 20 * 1024 * 1024, "16 MB together, under 20");
});

test("the list matches the starter shelf (all but The Book of Five Rings)", () => {
  const shelf = data.books.filter((b) => b.slug !== "the-book-of-five-rings");
  assert.equal(STARTER_FILES.length, 19);
  assert.deepEqual(
    STARTER_FILES.map(({ slug, title, author }) => ({ slug, title, author })),
    shelf.map(({ slug, title, author }) => ({ slug, title, author })),
  );
});

test("books are found by title and author, ignoring case, accents and punctuation", () => {
  assert.equal(plainKey("Niccolò  Machiavelli"), "niccolo machiavelli");
  assert.equal(
    plainKey("Alice’s Adventures in Wonderland"),
    plainKey("Alices adventures in wonderland"),
  );
  const books = [
    { id: "1", title: "Dracula", author: "Bram Stoker", file_path: null, status: "published" },
    { id: "2", title: "jane eyre", author: "Charlotte Bronte", file_path: "x.pdf" },
    { id: "3", title: "Frankenstein", author: "Mary Shelley", file_path: null, status: "archived" },
    { id: "4", title: "Dracula", author: "Someone Else", file_path: null },
  ];
  const rows = starterRows(books);
  const by = (slug: string) => rows.find((r) => r.slug === slug)!;
  assert.equal(by("dracula").state, "todo");
  assert.equal(by("dracula").book?.id, "1", "same title, other author: not it");
  assert.equal(by("jane-eyre").state, "ready", "already has a file: left alone");
  assert.equal(by("frankenstein").state, "missing", "archived books are left alone");
  assert.equal(by("treasure-island").state, "missing");
});

test("a starter book's own file opens from the site; anything else stays a storage path", () => {
  for (const f of STARTER_FILES) assert.ok(isSiteBookFile(starterFileUrl(f.slug)), f.slug);
  assert.equal(isSiteBookFile("abc/book.pdf"), false);
  assert.equal(isSiteBookFile("/starter-books/../secret.pdf"), false);
  assert.equal(isSiteBookFile("https://example.com/starter-books/x.pdf"), false);
  assert.equal(isSiteBookFile(null), false);
});
