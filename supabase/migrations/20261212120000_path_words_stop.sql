-- «كلمات» (words) stops on the lesson path: an exercises stop whose mode is 'words' keeps a list
-- of vocabulary (word, article, plural, Arabic meaning, example, emoji and its recorded voice).
-- Learners read the words; only admins write them. The voice files sit in a public bucket so the
-- learner page plays them straight away; only admins upload or remove them.

-- 1. A third exercise mode, and how many words a stop holds (shown on the map).
alter table public.rita_path_items drop constraint if exists path_exercise_mode_valid;
alter table public.rita_path_items
  add constraint path_exercise_mode_valid check (
    exercise_mode is null or (kind = 'exercises' and exercise_mode in ('quiz', 'clips', 'words'))
  );

alter table public.rita_path_items
  add column if not exists word_count integer not null default 0;
alter table public.rita_path_items drop constraint if exists path_word_count_valid;
alter table public.rita_path_items
  add constraint path_word_count_valid check (word_count >= 0 and word_count <= 30);

-- 2. The words of each words stop (one row per stop).
create table if not exists public.rita_path_words (
  item_id uuid primary key references public.rita_path_items (id) on delete cascade,
  words jsonb not null default '[]'::jsonb,
  exercises text[] not null default '{}',
  version uuid not null default gen_random_uuid(),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint path_words_list check (
    jsonb_typeof(words) = 'array' and jsonb_array_length(words) <= 30
  ),
  constraint path_words_exercises check (
    exercises <@ array['meaning', 'listen', 'reverse', 'match', 'letters', 'blank', 'speak']::text[]
  )
);

alter table public.rita_path_words enable row level security;

drop policy if exists "path words are readable" on public.rita_path_words;
create policy "path words are readable" on public.rita_path_words
  for select to authenticated using (true);

drop policy if exists "admins manage path words" on public.rita_path_words;
create policy "admins manage path words" on public.rita_path_words
  for all to authenticated
  using (public.has_role(auth.uid(), 'admin'::public.app_role))
  with check (public.has_role(auth.uid(), 'admin'::public.app_role));

drop trigger if exists rita_path_words_updated_at on public.rita_path_words;
create trigger rita_path_words_updated_at before update on public.rita_path_words
  for each row execute function public.set_updated_at();

-- 3. The words' voice: MP3 files under words/<stop id>/, public to read, 2 MB a file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rita-word-audio', 'rita-word-audio', true, 2097152, array['audio/mpeg'])
on conflict (id) do nothing;

drop policy if exists "admins manage word audio" on storage.objects;
create policy "admins manage word audio" on storage.objects
  for all to authenticated
  using (bucket_id = 'rita-word-audio' and public.has_role(auth.uid(), 'admin'::public.app_role))
  with check (bucket_id = 'rita-word-audio' and public.has_role(auth.uid(), 'admin'::public.app_role));

notify pgrst, 'reload schema';
