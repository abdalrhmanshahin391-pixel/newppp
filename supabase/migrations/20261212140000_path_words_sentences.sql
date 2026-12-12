-- Whole sentences in «كلمات» stops: each stop keeps up to 10 sentences (text, Arabic meaning, a
-- focus word and its recorded voice) next to its words, and two more exercises: the meaning of a
-- sentence and putting a sentence's words in order. Apply after 20261212120000_path_words_stop.sql.

alter table public.rita_path_words
  add column if not exists sentences jsonb not null default '[]'::jsonb;

alter table public.rita_path_words drop constraint if exists path_words_sentences;
alter table public.rita_path_words
  add constraint path_words_sentences check (
    jsonb_typeof(sentences) = 'array' and jsonb_array_length(sentences) <= 20
  );

alter table public.rita_path_words drop constraint if exists path_words_exercises;
alter table public.rita_path_words
  add constraint path_words_exercises check (
    exercises <@ array[
      'meaning', 'listen', 'reverse', 'match', 'letters', 'blank', 'speak',
      'sentence_meaning', 'sentence_order'
    ]::text[]
  );

notify pgrst, 'reload schema';
