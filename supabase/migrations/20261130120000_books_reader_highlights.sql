-- Library, the reader: highlights and notes («ظلّل» on the circle, «دفتري» in the panel).
--
--   book_highlights            what each reader highlighted on a page of a published book, in one
--                              of four colours, with an optional note. Their own rows only: nobody
--                              else (not even an admin) reads them. A highlight is placed by where
--                              it starts and ends in the page's selectable text (the page's words
--                              one after another, as the reader's text layer has them), with the
--                              words themselves kept to find it again if a page's text changes.
--   book_highlights_put(...)   saves a highlight and, in the same step, removes the reader's own
--                              highlights it replaces (a new highlight over old ones joins them).
--                              It runs as the caller, so the rules below apply to it.
--
-- At most 2000 highlights per reader per book. A reader's own books (user_books) keep theirs on
-- their device, like their bookmarks; nothing about those books is stored here.
-- Everything here only adds, and the file can be run again safely. No Edge Function, no scheduled
-- work.

create table if not exists public.book_highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  page integer not null check (page between 1 and 5000),
  start_at integer not null check (start_at >= 0),
  end_at integer not null,
  quote text not null check (char_length(quote) between 1 and 5000),
  color text not null default 'yellow' check (color in ('yellow', 'green', 'blue', 'pink')),
  note text check (note is null or char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint book_highlights_span check (end_at > start_at and end_at - start_at <= 6000)
);

create index if not exists book_highlights_reader_page
  on public.book_highlights (user_id, book_id, page);
create index if not exists book_highlights_reader_recent
  on public.book_highlights (user_id, updated_at desc);
create index if not exists book_highlights_book on public.book_highlights (book_id);

drop trigger if exists book_highlights_updated_at on public.book_highlights;
create trigger book_highlights_updated_at before update on public.book_highlights
  for each row execute function public.set_updated_at();

-- At most 2000 per reader per book (the count is taken under a lock on that reader and book, so
-- two saves at once cannot both slip past it).
create or replace function public.book_highlights_limit()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(
    hashtextextended('book_highlights:' || new.user_id::text || ':' || new.book_id::text, 0));
  if (select count(*) from public.book_highlights
      where user_id = new.user_id and book_id = new.book_id) >= 2000 then
    raise exception 'book_highlights_full' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists book_highlights_limit on public.book_highlights;
create trigger book_highlights_limit before insert on public.book_highlights
  for each row execute function public.book_highlights_limit();

alter table public.book_highlights enable row level security;

drop policy if exists "readers read their highlights" on public.book_highlights;
create policy "readers read their highlights" on public.book_highlights
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "readers add highlights" on public.book_highlights;
create policy "readers add highlights" on public.book_highlights
  for insert to authenticated
  with check (user_id = auth.uid() and public.book_is_published(book_id));

drop policy if exists "readers change their highlights" on public.book_highlights;
create policy "readers change their highlights" on public.book_highlights
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "readers remove their highlights" on public.book_highlights;
create policy "readers remove their highlights" on public.book_highlights
  for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.book_highlights from anon, authenticated;
grant select, insert, delete on public.book_highlights to authenticated;
-- Only the colour and the note change in place; a new place is a new highlight (put, below).
grant update (color, note) on public.book_highlights to authenticated;

create or replace function public.book_highlights_put(
  p_book uuid,
  p_page integer,
  p_start integer,
  p_end integer,
  p_quote text,
  p_color text,
  p_note text,
  p_replace uuid[] default '{}'
)
returns public.book_highlights
language plpgsql
set search_path = public
as $$
declare
  saved public.book_highlights;
  first_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  -- Only the caller's own highlights on the same page are replaced (and the rules check it too).
  with gone as (
    delete from public.book_highlights
    where id = any(coalesce(p_replace, '{}'))
      and user_id = auth.uid()
      and book_id = p_book
      and page = p_page
    returning created_at
  )
  select min(created_at) into first_at from gone;

  insert into public.book_highlights (book_id, page, start_at, end_at, quote, color, note, created_at)
  values (
    p_book, p_page, p_start, p_end, p_quote, coalesce(p_color, 'yellow'),
    nullif(btrim(coalesce(p_note, '')), ''), coalesce(first_at, now())
  )
  returning * into saved;
  return saved;
end;
$$;

revoke all on function public.book_highlights_put(uuid, integer, integer, integer, text, text, text, uuid[])
  from public, anon;
grant execute on function public.book_highlights_put(uuid, integer, integer, integer, text, text, text, uuid[])
  to authenticated;
