-- Library: the German shelf of 20 graded readers (migration 20261212180000), added after the
-- English starter shelf. The runner applied it twice, so the counts below also prove it is safe
-- to run again (pgTAP). Runs from the repository root (the runner's directory).
\set ON_ERROR_STOP on
begin;
select no_plan();

insert into auth.users values ('a8500000-0000-4000-8000-000000000001');
insert into public.user_roles values ('a8500000-0000-4000-8000-000000000001', 'admin');
\set admin '''a8500000-0000-4000-8000-000000000001'''

-- ---- what was added -------------------------------------------------------------------------
select is((select count(*)::int from public.books where language = 'de'), 20, 'twenty German books, run twice');
select is((select count(distinct cover_path)::int from public.books where cover_path like '/book-covers/de-%'), 20,
  'each with its own cover');
select is((select count(*)::int from public.books
  where language = 'de' and status = 'published' and rights_checked
    and file_path = '/starter-books/' || substr(cover_path, 14, length(cover_path) - 18) || '.pdf'), 20,
  'all published, rights-checked, each with the PDF that has its cover''s name');
select is((select count(*)::int from public.books where language = 'de' and (pages is null or pages < 1)), 0,
  'every one has its page count');
select is((select count(*)::int from public.books b where language = 'de'
  and not exists (select 1 from public.book_categories c where c.id = b.category_id)), 0, 'every book has its category');
select is((select count(*)::int from public.book_categories where name_en = 'Easy Readers'), 1,
  'one new category, «قصص سهلة», added once');
select is((select count(*)::int from public.book_categories where name_en in
  ('Wisdom & Strategy', 'Classic Novels', 'Mystery & Detective', 'Gothic & Horror', 'Adventure & Sci-Fi', 'Fantasy & Fairy Tales')), 6,
  'the English shelf''s categories are reused, not doubled');
select is((select category_id from public.books where title = 'Das Haus am See'),
  (select category_id from public.books where title = 'Dracula'), 'German and English gothic books share a shelf');
select is((select count(*)::int from public.books where language = 'en' and cover_path like '/book-covers/%'), 20,
  'the English starter shelf is untouched');
select ok((select import_key = public.book_key(title) || '|' || public.book_key(author) from public.books where title = 'Mord im Museum'),
  'the import key is the one the CSV import makes');
select is((select string_agg(level, ',' order by level) from (select distinct level from public.books where language = 'de') l),
  'A1,A2,B1', 'levels A1 to B1');

-- ---- who sees what ----------------------------------------------------------------------------
select is(test_value(null, $$select to_jsonb(count(*)) from public.books where language = 'de'$$)::int, 20,
  'a visitor sees all twenty');
select is(test_value(null, $$select public.books_browse(p_languages => '{de}')$$) -> 'total', '20'::jsonb,
  'the German filter finds them');
select is(test_value(null, $$select public.books_browse(p_query => 'Rotkäppchen')$$) -> 'total', '1'::jsonb,
  'the German title finds a book');
select is(test_value(null, $$select public.books_browse(p_query => 'البيت على البحيرة')$$) -> 'total', '1'::jsonb,
  'and so does its Arabic title');

-- ---- an admin who already has one of the books ----------------------------------------------------
delete from public.books where title = 'Faust (nacherzählt)';
insert into public.books (title, author, status, rights_checked)
values ('FAUST (Nacherzählt) ', 'nach Johann Wolfgang von Goethe', 'draft', false);
\i supabase/migrations/20261212180000_books_german_library.sql
select is((select count(*)::int from public.books where public.book_key(title) = public.book_key('Faust (nacherzählt)')), 1,
  'a book that is already there is not added again');
select is((select status from public.books where public.book_key(title) = public.book_key('Faust (nacherzählt)')), 'draft',
  'and it is left as the admin has it');
select is((select count(*)::int from public.books where language = 'de'), 19,
  'nineteen German books from the shelf (the admin''s own Faust is not marked German)');

select * from finish(true);
rollback;
