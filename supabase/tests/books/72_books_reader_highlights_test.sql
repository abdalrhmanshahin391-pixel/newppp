-- Library, the reader: highlights and notes — they stay with their reader, only on published books,
-- a new highlight replaces the reader's own ones it covers, at most 2000 per reader per book
-- (pgTAP, on the real migrations).
\set ON_ERROR_STOP on
begin;
select no_plan();

-- The runner gives every table all rights to signed-in users (as Supabase does); this table's own
-- rights are the migration's, so they are put back here.
revoke all on public.book_highlights from anon, authenticated;
grant select, insert, delete on public.book_highlights to authenticated;
grant update (color, note) on public.book_highlights to authenticated;

insert into auth.users values
  ('a7200000-0000-4000-8000-000000000001'), ('b7200000-0000-4000-8000-000000000002'),
  ('c7200000-0000-4000-8000-000000000003');
insert into public.user_roles values ('a7200000-0000-4000-8000-000000000001', 'admin');
\set admin '''a7200000-0000-4000-8000-000000000001'''
\set one '''b7200000-0000-4000-8000-000000000002'''
\set two '''c7200000-0000-4000-8000-000000000003'''

insert into public.book_categories (id, name_ar, name_en, color, icon) values
  ('c7200000-0000-4000-8000-000000000009', 'كتب التظليل', 'Highlight books', 'teal', 'book');
insert into public.books (id, title, author, category_id, level, language, status, rights_checked, file_path) values
  ('e7200000-0000-4000-8000-000000000001', 'Open', 'W', 'c7200000-0000-4000-8000-000000000009', 'B1', 'en', 'published', true, 'h1/book.pdf'),
  ('e7200000-0000-4000-8000-000000000002', 'Draft', 'W', null, 'B1', 'en', 'draft', false, 'h2/book.pdf'),
  ('e7200000-0000-4000-8000-000000000003', 'Other', 'W', 'c7200000-0000-4000-8000-000000000009', 'B1', 'en', 'published', true, 'h3/book.pdf');
\set open '''e7200000-0000-4000-8000-000000000001'''
\set draft '''e7200000-0000-4000-8000-000000000002'''
\set other '''e7200000-0000-4000-8000-000000000003'''

-- ---- structure -------------------------------------------------------------------------------
select has_table('public', 'book_highlights', 'highlights table');
select ok((select relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relname = 'book_highlights'),
  'row level security on highlights');
select has_function('public', 'book_highlights_put',
  array['uuid', 'integer', 'integer', 'integer', 'text', 'text', 'text', 'uuid[]'], 'book_highlights_put');
select ok(not has_function_privilege('anon', 'public.book_highlights_put(uuid, integer, integer, integer, text, text, text, uuid[])', 'execute'),
  'visitors cannot save highlights');
select ok(not has_table_privilege('anon', 'public.book_highlights', 'select'), 'visitors cannot read highlights');
select ok(not has_column_privilege('authenticated', 'public.book_highlights', 'start_at', 'update'),
  'a highlight''s place is not changed in place');
select ok(has_column_privilege('authenticated', 'public.book_highlights', 'note', 'update'), 'its note is');

-- ---- adding ----------------------------------------------------------------------------------
select lives_ok(format($$select test_as(%L, $q$insert into public.book_highlights (id, book_id, page, start_at, end_at, quote, color) values
  ('f7200000-0000-4000-8000-000000000001', 'e7200000-0000-4000-8000-000000000001', 3, 10, 40, 'Occupy thyself with few things', 'yellow'),
  ('f7200000-0000-4000-8000-000000000002', 'e7200000-0000-4000-8000-000000000001', 3, 60, 90, 'In a word, thy life is short.', 'green')$q$)$$, :one),
  'a reader highlights on a published book');
select throws_ok(format($$select test_as(%L, $q$insert into public.book_highlights (book_id, page, start_at, end_at, quote) values ('e7200000-0000-4000-8000-000000000002', 1, 0, 4, 'Hook')$q$)$$, :one),
  '42501', null, 'not in a draft');
select throws_ok(format($$select test_as(%L, $q$insert into public.book_highlights (user_id, book_id, page, start_at, end_at, quote) values ('c7200000-0000-4000-8000-000000000003', 'e7200000-0000-4000-8000-000000000001', 1, 0, 4, 'Hook')$q$)$$, :one),
  '42501', null, 'not for someone else');
select throws_ok(format($$select test_as(%L, $q$insert into public.book_highlights (book_id, page, start_at, end_at, quote, color) values ('e7200000-0000-4000-8000-000000000001', 1, 0, 4, 'Hook', 'orange')$q$)$$, :one),
  '23514', null, 'one of the four colours');
select throws_ok(format($$select test_as(%L, $q$insert into public.book_highlights (book_id, page, start_at, end_at, quote) values ('e7200000-0000-4000-8000-000000000001', 1, 8, 8, 'Hook')$q$)$$, :one),
  '23514', null, 'it ends after it starts');
select throws_ok(format($$select test_as(%L, $q$insert into public.book_highlights (book_id, page, start_at, end_at, quote) values ('e7200000-0000-4000-8000-000000000001', 0, 0, 4, 'Hook')$q$)$$, :one),
  '23514', null, 'a real page number');
select throws_ok(format($$select test_as(%L, $q$insert into public.book_highlights (book_id, page, start_at, end_at, quote, note) values ('e7200000-0000-4000-8000-000000000001', 1, 0, 4, 'Hook', repeat('n', 2001))$q$)$$, :one),
  '23514', null, 'a note is at most 2000 characters');
select throws_ok(format($$select test_as(null, $q$insert into public.book_highlights (book_id, page, start_at, end_at, quote) values ('e7200000-0000-4000-8000-000000000001', 1, 0, 4, 'Hook')$q$)$$),
  '42501', null, 'a visitor cannot highlight');

-- ---- reading ---------------------------------------------------------------------------------
select is(test_value(:one, $$select to_jsonb(array_agg(color order by start_at)) from public.book_highlights$$),
  '["yellow", "green"]'::jsonb, 'a reader reads their highlights');
select is(test_value(:two, $$select to_jsonb(count(*)) from public.book_highlights$$)::int, 0, 'another reader sees none of them');
select is(test_value(:admin, $$select to_jsonb(count(*)) from public.book_highlights$$)::int, 0, 'nor does the admin');

-- ---- changing --------------------------------------------------------------------------------
select is(test_value(:one, $$with u as (update public.book_highlights set note = 'The thought: fewer things, more calm.' where id = 'f7200000-0000-4000-8000-000000000001' returning 1) select to_jsonb(count(*)) from u$$)::int,
  1, 'a reader writes a note on their highlight');
select is(test_value(:two, $$with u as (update public.book_highlights set color = 'pink' returning 1) select to_jsonb(count(*)) from u$$)::int,
  0, 'another reader cannot change it');
select throws_ok(format($$select test_as(%L, $q$update public.book_highlights set start_at = 0 where id = 'f7200000-0000-4000-8000-000000000001'$q$)$$, :one),
  '42501', null, 'its place does not change in place');
select ok((select updated_at >= created_at from public.book_highlights where id = 'f7200000-0000-4000-8000-000000000001'),
  'a change moves its time');

-- ---- put: a new highlight over old ones joins them -------------------------------------------
select is(test_value(:one, $$select to_jsonb(r.start_at) from public.book_highlights_put('e7200000-0000-4000-8000-000000000001', 3, 10, 90,
  'Occupy thyself ... thy life is short.', 'blue', 'The thought: fewer things, more calm.',
  array['f7200000-0000-4000-8000-000000000001', 'f7200000-0000-4000-8000-000000000002']::uuid[]) r$$)::int,
  10, 'put saves the joined highlight');
select is(test_value(:one, $$select to_jsonb(array_agg(jsonb_build_array(start_at, end_at, color, note))) from public.book_highlights$$),
  '[[10, 90, "blue", "The thought: fewer things, more calm."]]'::jsonb, 'and the two it covered are gone');
select is(test_value(:one, $$select to_jsonb(r.note is null) from public.book_highlights_put('e7200000-0000-4000-8000-000000000001', 4, 0, 5, 'Hast thou', 'pink', '   ', '{}') r$$),
  'true'::jsonb, 'a blank note is no note');
select lives_ok(format($$select test_as(%L, $q$insert into public.book_highlights (id, book_id, page, start_at, end_at, quote) values ('f7200000-0000-4000-8000-000000000009', 'e7200000-0000-4000-8000-000000000001', 3, 0, 5, 'Theirs')$q$)$$, :two),
  'another reader highlights the same page');
select lives_ok(format($$select test_as(%L, $q$select public.book_highlights_put('e7200000-0000-4000-8000-000000000001', 3, 0, 5, 'Mine', 'yellow', null, array['f7200000-0000-4000-8000-000000000009']::uuid[])$q$)$$, :one),
  'put with someone else''s highlight');
select is((select count(*)::int from public.book_highlights where id = 'f7200000-0000-4000-8000-000000000009'), 1,
  'does not remove it');
select throws_ok(format($$select test_as(%L, $q$select public.book_highlights_put('e7200000-0000-4000-8000-000000000002', 1, 0, 4, 'Hook', 'yellow', null, '{}')$q$)$$, :one),
  '42501', null, 'put follows the same rules (no drafts)');
select throws_ok($$select test_as(null, $q$select public.book_highlights_put('e7200000-0000-4000-8000-000000000001', 1, 0, 4, 'Hook', 'yellow', null, '{}')$q$)$$,
  '42501', null, 'nor visitors');

-- ---- the limit -------------------------------------------------------------------------------
insert into public.book_highlights (user_id, book_id, page, start_at, end_at, quote)
select :one, :other, 1, n, n + 1, 'x' from generate_series(0, 1999) n;
select throws_ok(format($$select test_as(%L, $q$insert into public.book_highlights (book_id, page, start_at, end_at, quote) values ('e7200000-0000-4000-8000-000000000003', 2, 0, 4, 'Hook')$q$)$$, :one),
  'P0001', 'book_highlights_full', 'at most 2000 per reader per book');
select lives_ok(format($$select test_as(%L, $q$insert into public.book_highlights (book_id, page, start_at, end_at, quote) values ('e7200000-0000-4000-8000-000000000003', 2, 0, 4, 'Hook')$q$)$$, :two),
  'another reader still can');
select lives_ok(format($$select test_as(%L, $q$select public.book_highlights_put('e7200000-0000-4000-8000-000000000003', 1, 0, 9, 'xxxxxxxxx', 'green', null, (select array_agg(id) from public.book_highlights where book_id = 'e7200000-0000-4000-8000-000000000003' and start_at < 9))$q$)$$, :one),
  'a full book still takes a highlight that joins old ones');

-- ---- removing --------------------------------------------------------------------------------
select is(test_value(:two, $$with d as (delete from public.book_highlights where user_id <> auth.uid() returning 1) select to_jsonb(count(*)) from d$$)::int,
  0, 'another reader cannot remove them');
select is(test_value(:one, $$with d as (delete from public.book_highlights where page = 4 returning 1) select to_jsonb(count(*)) from d$$)::int,
  1, 'a reader removes their own');
delete from public.books where id = :open;
select is((select count(*)::int from public.book_highlights where book_id = :open), 0, 'highlights go with the book');
delete from auth.users where id = :two;
select is((select count(*)::int from public.book_highlights where user_id = :two), 0, 'and with the reader');

select * from finish(true);
rollback;
