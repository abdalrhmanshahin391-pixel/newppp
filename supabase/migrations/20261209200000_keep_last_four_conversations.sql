-- Keep each account's last four conversations (Dec 2026, the owner's choice).
--
-- An account keeps its four newest conversations that have messages (by their last message, then
-- by when they were made), in every learning language together. Everything else of that account's
-- free conversations is deleted from the database:
--   * older conversations, pinned ones too;
--   * hidden (archived) conversations;
--   * empty conversations made more than an hour ago (a hold on the circle let go before the call).
-- With a conversation go its messages, reports, reviews and replay rows (they cascade), and the
-- detailed turn records of its calls (rita_v3_events, rita_v3_learning_staging). The call rows
-- themselves stay (rita_v3_sessions, conversation_id set to null): the daily voice time is counted
-- from them, and its tables refuse their deletion.
--
-- It runs once below for every account, and then by itself each time a conversation gets its first
-- message (a trigger: no scheduled job, no Edge Function). Idempotent: safe to run again.

create or replace function public.rita_keep_recent_conversations(_user_id uuid, _keep integer default 4)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  doomed uuid[];
begin
  if _user_id is null then
    return 0;
  end if;

  select coalesce(array_agg(conversation.id), '{}')
    into doomed
  from public.rita_free_conversations conversation
  where conversation.user_id = _user_id
    and conversation.id not in (
      select kept.id
      from public.rita_free_conversations kept
      where kept.user_id = _user_id
        and kept.archived_at is null
        and kept.message_count > 0
      order by kept.last_message_at desc nulls last, kept.created_at desc, kept.id desc
      limit greatest(_keep, 0)
    )
    -- An empty conversation from the last hour may be a call that is starting now.
    and (
      conversation.message_count > 0
      or conversation.archived_at is not null
      or conversation.created_at < now() - interval '1 hour'
    );

  if cardinality(doomed) = 0 then
    return 0;
  end if;

  -- The detailed records of their calls first: the calls lose their conversation link below.
  delete from public.rita_v3_events event
  using public.rita_v3_sessions call
  where event.session_id = call.id
    and call.conversation_id = any(doomed);
  delete from public.rita_v3_learning_staging staged
  using public.rita_v3_sessions call
  where staged.session_id = call.id
    and call.conversation_id = any(doomed);

  delete from public.rita_free_conversations conversation
  where conversation.id = any(doomed);

  return cardinality(doomed);
end;
$$;

revoke all on function public.rita_keep_recent_conversations(uuid, integer) from public;
revoke all on function public.rita_keep_recent_conversations(uuid, integer) from anon, authenticated;
grant execute on function public.rita_keep_recent_conversations(uuid, integer) to service_role;

-- A conversation got its first message: the account keeps its four newest.
create or replace function public.rita_keep_recent_conversations_on_first_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- The cleanup must never stop a learner's message from being saved.
  begin
    perform public.rita_keep_recent_conversations(new.user_id, 4);
  exception when others then
    raise warning 'rita_keep_recent_conversations failed: %', sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.rita_keep_recent_conversations_on_first_message() from public;
revoke all on function public.rita_keep_recent_conversations_on_first_message() from anon, authenticated;

drop trigger if exists rita_keep_recent_conversations_after_first_message
  on public.rita_free_conversations;
create trigger rita_keep_recent_conversations_after_first_message
  after update of message_count on public.rita_free_conversations
  for each row
  when (old.message_count = 0 and new.message_count > 0)
  execute function public.rita_keep_recent_conversations_on_first_message();

-- Once now, for every account that has conversations.
select public.rita_keep_recent_conversations(owner.user_id, 4)
from (select distinct user_id from public.rita_free_conversations) owner;
