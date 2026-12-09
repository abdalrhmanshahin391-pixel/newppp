-- Isolated synthetic users and conversations only, in conversation_management_test.
-- Each account keeps its four newest conversations with messages (20261209200000).
begin;
insert into auth.users values
 ('00000000-0000-4000-8000-0000000000a1'),
 ('00000000-0000-4000-8000-0000000000b2');

-- Learner A: six conversations made now; their messages are dated c1 (oldest) ... c4. Learner B: one.
insert into public.rita_free_conversations(id,user_id,pinned_at) values
 ('c0000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-0000000000a1',now()),
 ('c0000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-0000000000a1',null),
 ('c0000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-0000000000a1',null),
 ('c0000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-0000000000a1',null),
 ('c0000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-0000000000a1',null),
 ('c0000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-0000000000a1',null),
 ('c0000000-0000-4000-8000-0000000000b1','00000000-0000-4000-8000-0000000000b2',null);
insert into public.rita_free_conversation_messages(client_message_id,conversation_id,user_id,role,content,created_at) values
 (gen_random_uuid(),'c0000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-0000000000a1','user','hello',now()-interval '6 days'),
 (gen_random_uuid(),'c0000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-0000000000a1','user','hello',now()-interval '5 days'),
 (gen_random_uuid(),'c0000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-0000000000a1','user','hello',now()-interval '4 days'),
 (gen_random_uuid(),'c0000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-0000000000a1','user','hello',now()-interval '3 days'),
 (gen_random_uuid(),'c0000000-0000-4000-8000-0000000000b1','00000000-0000-4000-8000-0000000000b2','user','hello',now()-interval '9 days');
-- Four with messages: nothing deleted yet, and the empty c5 and c6 are new.
do $$ begin
  if (select count(*) from public.rita_free_conversations where user_id = '00000000-0000-4000-8000-0000000000a1') <> 6 then
    raise exception 'Deleted before there were more than four';
  end if;
end $$;

-- A hidden one, an empty one from three hours ago, and an empty one made now (a call starting).
insert into public.rita_free_conversations(id,user_id,created_at,archived_at) values
 ('c0000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-0000000000a1',now(),now()),
 ('c0000000-0000-4000-8000-000000000008','00000000-0000-4000-8000-0000000000a1',now()-interval '3 hours',null),
 ('c0000000-0000-4000-8000-000000000009','00000000-0000-4000-8000-0000000000a1',now(),null);

-- Calls with their turn records: one for the oldest conversation, one for a kept one.
insert into public.rita_v3_sessions(id,user_id,conversation_id) values
 ('d0000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-0000000000a1','c0000000-0000-4000-8000-000000000001'),
 ('d0000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-0000000000a1','c0000000-0000-4000-8000-000000000004');
insert into public.rita_v3_events(session_id,event_name) values
 ('d0000000-0000-4000-8000-000000000001','turn_ledger'),
 ('d0000000-0000-4000-8000-000000000004','turn_ledger');
insert into public.rita_v3_learning_staging(session_id) values
 ('d0000000-0000-4000-8000-000000000001');

-- c5 gets its first message: it pushes out c1 (pinned too), the hidden c7 and the old empty c8.
-- Then c6 gets its first: it pushes out c2.
insert into public.rita_free_conversation_messages(client_message_id,conversation_id,user_id,role,content,created_at)
values (gen_random_uuid(),'c0000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-0000000000a1','user','hi',now()-interval '2 days');
insert into public.rita_free_conversation_messages(client_message_id,conversation_id,user_id,role,content,created_at)
values (gen_random_uuid(),'c0000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-0000000000a1','user','hi',now()-interval '1 day');

do $$
declare kept text;
begin
  select string_agg(right(id::text, 2), ',' order by id) into kept
  from public.rita_free_conversations where user_id = '00000000-0000-4000-8000-0000000000a1';
  -- c3, c4, c5, c6 have messages; c9 is empty but new (a call starting now).
  if kept <> '03,04,05,06,09' then raise exception 'Kept the wrong conversations: %', kept; end if;
  if exists(select 1 from public.rita_free_conversation_messages where conversation_id in
    ('c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000002')) then
    raise exception 'Messages of deleted conversations stayed';
  end if;
  if exists(select 1 from public.rita_v3_events where session_id = 'd0000000-0000-4000-8000-000000000001')
    or exists(select 1 from public.rita_v3_learning_staging where session_id = 'd0000000-0000-4000-8000-000000000001') then
    raise exception 'Turn records of a deleted conversation stayed';
  end if;
  if not exists(select 1 from public.rita_v3_events where session_id = 'd0000000-0000-4000-8000-000000000004') then
    raise exception 'Turn records of a kept conversation were deleted';
  end if;
  -- The call row stays (voice time is counted from it), without its conversation.
  if not exists(select 1 from public.rita_v3_sessions where id = 'd0000000-0000-4000-8000-000000000001' and conversation_id is null) then
    raise exception 'The call row of a deleted conversation was removed or still linked';
  end if;
  if not exists(select 1 from public.rita_free_conversations where id = 'c0000000-0000-4000-8000-0000000000b1') then
    raise exception 'Another account lost a conversation';
  end if;
end $$;

-- Run again (the migration's own one-time pass): nothing more to delete.
do $$ begin
  if public.rita_keep_recent_conversations('00000000-0000-4000-8000-0000000000a1', 4) <> 0 then
    raise exception 'A second pass deleted more';
  end if;
end $$;

-- A learner cannot call the cleanup themselves.
set local role authenticated;
do $$ begin
  perform public.rita_keep_recent_conversations('00000000-0000-4000-8000-0000000000b2', 0);
  raise exception 'A learner could run the cleanup';
exception when insufficient_privilege then null;
end $$;
reset role;
rollback;
