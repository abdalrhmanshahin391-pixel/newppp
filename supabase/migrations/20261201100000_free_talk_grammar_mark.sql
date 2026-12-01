-- The free conversation's mark under the learner's sentence (Dec 2026): Uzyra marks a sentence the
-- learner said in the language they learn as right ('ok') or with a mistake ('fix'); the website
-- shows a small check or "!" under it, also when the conversation is opened again. Nothing for
-- Arabic lines, Uzyra's own messages or older messages (null). Written by the learner's own
-- session, like the rest of the row (the existing row-level security applies).
-- Idempotent: safe to run more than once.
alter table public.rita_free_conversation_messages
  add column if not exists grammar text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'rita_free_messages_grammar_check'
      and conrelid = 'public.rita_free_conversation_messages'::regclass
  ) then
    alter table public.rita_free_conversation_messages
      add constraint rita_free_messages_grammar_check
      check (grammar is null or (grammar in ('ok', 'fix') and role = 'user'));
  end if;
end $$;

-- PostgREST reads the new column at once.
notify pgrst, 'reload schema';
