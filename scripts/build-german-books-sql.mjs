// Builds the German-shelf migration from supabase/german-books/books.json (the one place the 20
// German books are written: title, author, level, description, category). A test fails when the
// migration file drifts from this output: run `node scripts/build-german-books-sql.mjs` after
// editing the data. Each book's PDF is public/starter-books/<slug>.pdf and its cover
// public/book-covers/<slug>.webp; both are files of the site, so the books open with no upload.
// The PDFs and covers are made by scripts/german-books/build_pdfs.py and build_covers.py.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DATA_FILE = join(root, "supabase", "german-books", "books.json");
export const MIGRATION_FILE = join(
  root,
  "supabase",
  "migrations",
  "20261212180000_books_german_library.sql",
);

/** The address a cover has on the site (the page serves public/ from the root). */
export const coverPathOf = (slug) => `/book-covers/${slug}.webp`;
/** The address a book's PDF has on the site; the reader opens it as it is. */
export const filePathOf = (slug) => `/starter-books/${slug}.pdf`;

export function buildGermanBooksSql(data) {
  const cats = data.categories.map((c) => ({
    key: c.key,
    name_ar: c.name_ar,
    name_en: c.name_en,
    color: c.color,
    icon: c.icon,
  }));
  const books = data.books.map((b) => ({
    slug: b.slug,
    title: b.title,
    alt_title: b.alt_title,
    author: b.author,
    year: b.year,
    pages: b.pages,
    level: b.level,
    category: b.category,
    description: b.description,
    cover_path: coverPathOf(b.slug),
    file_path: filePathOf(b.slug),
  }));
  const json = (value) => JSON.stringify(value, null, 2);
  for (const text of [json(cats), json(books)])
    if (text.includes("$json$")) throw new Error("the data must not contain $json$");

  return `-- Library: a German shelf of 20 graded readers (A1 to B1), for learners of German.
--
-- Every text was written for Uzywa: short original stories, and retellings in simple German of
-- old tales and public-domain classics (Grimm, old German legends, Aesop and Lessing, Kafka's
-- «Die Verwandlung», Goethe's «Faust»). The PDFs and covers are files of the site itself
-- (public/starter-books/<slug>.pdf and public/book-covers/<slug>.webp), so a book opens from
-- «اقرأ» straight away: nothing to upload.
--
-- Apply after the site with those files is live, or the books show with no cover and no file.
-- Safe to run again: a book that is already there (same import key, or the same title and author)
-- is left as it is, and a category is reused when its Arabic or English name exists (only
-- «قصص سهلة / Easy Readers» is new). Needs the library updates (status, import key) from before.
-- Nothing runs on a timer.

do $german$
declare
  v_cats  jsonb := $json$${json(cats)}$json$::jsonb;
  v_books jsonb := $json$${json(books)}$json$::jsonb;
  c       jsonb;
  b       jsonb;
  v_ids   jsonb := '{}'::jsonb;
  v_id    uuid;
  v_sort  integer;
  v_key   text;
  v_added integer := 0;
  v_kept  integer := 0;
begin
  if to_regprocedure('public.book_key(text)') is null
     or not exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'books' and column_name = 'import_key'
     ) then
    raise exception 'german_library_needs_library_updates'
      using hint = 'Apply the library database updates (status, import key) first.';
  end if;

  for c in select * from jsonb_array_elements(v_cats) loop
    select id into v_id from public.book_categories
      where public.book_key(name_en) = public.book_key(c->>'name_en')
         or public.book_key(name_ar) = public.book_key(c->>'name_ar')
      order by created_at
      limit 1;
    if v_id is null then
      select coalesce(max(sort), -1) + 1 into v_sort from public.book_categories;
      insert into public.book_categories (name_ar, name_en, color, icon, sort)
      values (c->>'name_ar', c->>'name_en', c->>'color', c->>'icon', v_sort)
      returning id into v_id;
    end if;
    v_ids := v_ids || jsonb_build_object(c->>'key', v_id);
  end loop;

  for b in select * from jsonb_array_elements(v_books) loop
    v_key := public.book_key(b->>'title') || '|' || public.book_key(b->>'author');
    if exists (
      select 1 from public.books x
      where x.import_key = v_key
         or (public.book_key(x.title) = public.book_key(b->>'title')
             and public.book_key(x.author) = public.book_key(b->>'author'))
    ) then
      v_kept := v_kept + 1;
      continue;
    end if;
    select coalesce(max(sort), -1) + 1 into v_sort from public.books
      where category_id = (v_ids->>(b->>'category'))::uuid;
    insert into public.books (
      title, alt_title, author, description, category_id, level, language, pages, year,
      cover_path, file_path, status, rights_checked, import_key, sort
    ) values (
      b->>'title',
      b->>'alt_title',
      b->>'author',
      b->>'description',
      (v_ids->>(b->>'category'))::uuid,
      b->>'level',
      'de',
      (b->>'pages')::integer,
      (b->>'year')::integer,
      b->>'cover_path',
      b->>'file_path',
      'published',
      true,
      v_key,
      v_sort
    );
    v_added := v_added + 1;
  end loop;

  raise notice 'german library: % books added, % already there', v_added, v_kept;
end
$german$;
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const data = JSON.parse(readFileSync(DATA_FILE, "utf8"));
  writeFileSync(MIGRATION_FILE, buildGermanBooksSql(data));
  console.log(`Wrote ${MIGRATION_FILE}`);
}
