// Uses an already-installed PGlite runtime, explicitly supplied by the caller. No network or production connection.
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
let db, parallel, parallelBoard, parallelTake;
const isolatedUrl = process.env.FREE_TALK_TEST_DATABASE_URL;
if (isolatedUrl) {
  const url = new URL(isolatedUrl);
  if (
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    url.pathname !== "/uzyra_free_talk_test"
  )
    throw new Error("Refusing a non-isolated database target");
  const { default: postgres } = await import("postgres");
  const pool = postgres(isolatedUrl, { max: 4, onnotice: () => {} });
  const connection = await pool.reserve();
  db = {
    query: async (text, args) => ({ rows: await connection.unsafe(text, args ?? []) }),
    exec: (sql) => connection.unsafe(sql).simple(),
    close: async () => {
      connection.release();
      await pool.end();
    },
  };
  parallel = (u, s) => pool.unsafe(`select public.free_talk_reserve('${id(u)}','${id(s)}')`);
  parallelBoard = (u, ms, ref) =>
    pool.unsafe(`select public.voice_board_charge('${id(u)}',${ms},'${ref}')->>'charged' as c`);
  parallelTake = (u) =>
    pool.unsafe(`select public.groq_request_take_for('${id(u)}')->>'used' as c`);
} else {
  if (!process.env.PGLITE_MODULE)
    throw new Error(
      "Supply an existing PGLITE_MODULE or an explicitly isolated FREE_TALK_TEST_DATABASE_URL",
    );
  const { PGlite } = await import(pathToFileURL(process.env.PGLITE_MODULE).href);
  db = new PGlite();
}
let checks = 0;
const exec = (sql, args) =>
  !args && sql.trim().slice(0, -1).includes(";") ? db.exec(sql) : db.query(sql, args);
const expect = async (sql, value = true) => {
  const r = await exec(sql);
  assert.deepEqual(Object.values(r.rows[0])[0], value, sql);
  checks++;
};
const denied = async (sql, code) => {
  await assert.rejects(
    () => exec(sql),
    (e) => e.message.includes(code),
  );
  checks++;
};
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const reserve = (u, s) => exec(`select public.free_talk_reserve('${id(u)}','${id(s)}')`);
try {
  await db.exec(
    await readFile(new URL("../supabase/tests/free-talk-fixture.sql", import.meta.url), "utf8"),
  );
  const migration = await readFile(
    new URL("../supabase/migrations/20261118010000_free_talk_time_budget.sql", import.meta.url),
    "utf8",
  );
  await db.exec(migration);
  await db.exec(migration);
  checks++;
  for (let n = 1; n <= 8; n++)
    await exec("insert into auth.users values($1,case when $2 then now() else null end)", [
      id(n),
      n !== 8,
    ]);
  await exec(
    `insert into public.user_roles values('${id(1)}','admin'); insert into public.user_plans values('${id(3)}','pro'),('${id(4)}','pro');`,
  );
  for (let n = 11; n <= 35; n++)
    await exec("insert into public.rita_v3_sessions values($1,$2)", [
      id(n),
      id(n === 13 ? 2 : n === 14 ? 8 : n === 15 ? 1 : 2),
    ]);
  await denied(`select public.free_talk_reserve('${id(2)}','${id(11)}')`, "free_talk_not_enabled");
  await exec("update public.free_talk_config set enabled=true");
  await expect(`select (public.free_talk_budget('${id(1)}')->>'unlimited')::boolean`);
  await expect(`select (public.free_talk_budget('${id(2)}')->>'remainingSeconds')::int`, 600);
  await denied(`select public.free_talk_budget('${id(8)}')`, "free_talk_email_unverified");
  await denied(`select public.free_talk_budget('${id(3)}')`, "free_talk_payment_unverified");
  await exec(
    `insert into public.subscriptions values('${id(4)}','pro','active',now()+interval '1 day','sandbox')`,
  );
  await denied(`select public.free_talk_budget('${id(4)}')`, "free_talk_payment_unverified");
  await exec("update public.subscriptions set environment='live'");
  await expect(`select (public.free_talk_budget('${id(4)}')->>'limitSeconds')::int`, 21600);
  await denied(
    `select public.free_talk_reserve('${id(3)}','${id(11)}')`,
    "free_talk_session_owner",
  );
  const attempts = await Promise.allSettled([
    (parallel ?? reserve)(2, 11),
    (parallel ?? reserve)(2, 12),
  ]);
  assert.equal(attempts.filter((x) => x.status === "fulfilled").length, 1);
  checks++;
  const live = attempts[0].status === "fulfilled" ? 11 : 12;
  await denied(
    `select public.free_talk_reserve('${id(2)}','${id(live)}')`,
    "free_talk_session_replayed",
  );
  await denied(
    `delete from public.rita_v3_sessions where id='${id(live)}'`,
    "violates foreign key constraint",
  );
  await exec(`select public.free_talk_claim('${id(live)}')`);
  await denied(`select public.free_talk_claim('${id(live)}')`, "free_talk_invalid_lease");
  await exec(`select public.free_talk_close('${id(2)}','${id(live)}')`);
  await expect(`select public.free_talk_bind('${id(live)}','late-worker')`, false);
  await denied(
    `select public.free_talk_reserve('${id(2)}','${id(13)}')`,
    "free_talk_already_active",
  );
  await exec(
    `select public.free_talk_settle('${id(live)}'); select public.free_talk_settle('${id(live)}')`,
  );
  await expect(`select (public.free_talk_budget('${id(2)}')->>'remainingSeconds')::int`, 600);
  await reserve(2, 13);
  await exec(
    `select public.free_talk_claim('${id(13)}');select public.free_talk_bind('${id(13)}','worker');`,
  );
  await exec(
    `update public.free_talk_sessions set created_at=clock_timestamp()-interval '600 seconds',deadline=clock_timestamp()-interval '0.01 seconds' where id='${id(13)}'`,
  );
  await denied(`select public.free_talk_reserve('${id(2)}','${id(16)}')`, "free_talk_exhausted");
  await exec(`select public.free_talk_settle('${id(13)}')`);
  await expect(`select charged_seconds from public.free_talk_sessions where id='${id(13)}'`, 600);
  await reserve(1, 15);
  await expect(`select reserved_seconds from public.free_talk_sessions where id='${id(15)}'`, 3600);
  for (const role of ["anon", "authenticated"]) {
    await exec("set role " + role);
    await denied(`select public.free_talk_budget('${id(1)}')`, "permission denied");
    await denied("select * from public.free_talk_sessions", "permission denied");
    await denied(`select public.activate_user_plan('${id(2)}','ultimate')`, "permission denied");
    await exec("reset role");
  }
  await expect(`select public.free_talk_close('${id(2)}','${id(15)}') is null`);
  await denied(
    `select public.free_talk_reserve('${id(8)}','${id(14)}')`,
    "free_talk_email_unverified",
  );
  for (let n = 60; n <= 66; n++)
    await exec("insert into public.rita_v3_sessions values($1,$2)", [id(n), id(5)]);
  for (let n = 60; n < 66; n++) {
    await reserve(5, n);
    await exec(`select public.free_talk_close('${id(5)}','${id(n)}')`);
    await denied(`select public.free_talk_claim('${id(n)}')`, "free_talk_invalid_lease");
  }
  await denied(
    `select public.free_talk_reserve('${id(5)}','${id(66)}')`,
    "free_talk_start_rate_limit",
  );
  await expect(
    `select bool_and(not has_function_privilege('authenticated',oid,'EXECUTE') and not has_function_privilege('anon',oid,'EXECUTE') and has_function_privilege('service_role',oid,'EXECUTE')) from pg_proc where pronamespace='public'::regnamespace and proname like 'free_talk_%'`,
  );
  await exec(`insert into public.rita_v3_sessions values('${id(41)}','${id(4)}')`);
  await exec(
    `insert into public.free_talk_sessions(id,user_id,period_key,reserved_seconds,charged_seconds,created_at,deadline,state,room_name) values('${id(41)}','${id(4)}','2000-01',3600,3600,'2000-01-01','2000-01-01 01:00Z','closed','old-month')`,
  );
  await expect(`select (public.free_talk_budget('${id(4)}')->>'remainingSeconds')::int`, 21600);
  await exec(`delete from auth.users where id='${id(1)}'`);
  await expect(`select count(*)::int from public.free_talk_sessions where user_id='${id(1)}'`, 0);
  // One budget for every call, renewed each day (20261126180000_daily_voice_budget.sql).
  const daily = await readFile(
    new URL("../supabase/migrations/20261126180000_daily_voice_budget.sql", import.meta.url),
    "utf8",
  );
  await db.exec(daily);
  await db.exec(daily);
  await exec(`insert into auth.users values('${id(70)}',now())`);
  for (const n of [71, 72, 73])
    await exec(`insert into public.rita_v3_sessions values('${id(n)}','${id(70)}')`);
  await exec(
    "update public.plans set free_talk_seconds=1800,free_talk_period='daily' where slug='starter'",
  );
  await expect(
    `select public.free_talk_budget('${id(70)}')->>'period' = to_char(now() at time zone 'Asia/Amman','YYYY-MM-DD')`,
  );
  await expect(`select (public.free_talk_budget('${id(70)}')->>'remainingSeconds')::int`, 1800);
  await expect(
    `select (public.free_talk_budget('${id(70)}')->>'resetsAt')::timestamptz = (date_trunc('day',now() at time zone 'Asia/Amman')+interval '1 day') at time zone 'Asia/Amman'`,
  );
  // Free talk switched off: a lesson call still gets its time, a free conversation does not.
  await exec("update public.free_talk_config set enabled=false");
  await denied(`select public.free_talk_reserve('${id(70)}','${id(71)}')`, "free_talk_not_enabled");
  await expect(
    `select (public.free_talk_reserve('${id(70)}','${id(72)}',false)->>'reservedSeconds')::int`,
    1800,
  );
  // Yesterday's calls do not count today.
  await exec(
    `update public.free_talk_sessions set state='closed',charged_seconds=1800,period_key='2000-01-01' where id='${id(72)}'`,
  );
  await expect(`select (public.free_talk_budget('${id(70)}')->>'remainingSeconds')::int`, 1800);
  // Today's calls do.
  await exec(
    `update public.free_talk_sessions set period_key=to_char(now() at time zone 'Asia/Amman','YYYY-MM-DD') where id='${id(72)}'`,
  );
  await denied(
    `select public.free_talk_reserve('${id(70)}','${id(73)}',false)`,
    "free_talk_exhausted",
  );
  await expect(
    `select bool_and(not has_function_privilege('authenticated',oid,'EXECUTE') and has_function_privilege('service_role',oid,'EXECUTE')) from pg_proc where pronamespace='public'::regnamespace and proname like 'free_talk_%'`,
  );
  // Groq requests a month (20261126190000_groq_request_quota.sql).
  const groq = await readFile(
    new URL("../supabase/migrations/20261126190000_groq_request_quota.sql", import.meta.url),
    "utf8",
  );
  await db.exec(groq);
  await db.exec(groq);
  await exec("update public.plans set max_groq_requests=2 where slug='starter'");
  await exec(`insert into auth.users values('${id(90)}',now())`);
  await expect(`select (public.groq_request_take_for('${id(90)}')->>'used')::int`, 1);
  await expect(`select (public.groq_request_take_for('${id(90)}')->>'used')::int`, 2);
  await denied(`select public.groq_request_take_for('${id(90)}')`, "groq_requests_used");
  // Last month's requests do not count this month.
  await exec(`update public.groq_request_usage set period='2000-01' where user_id='${id(90)}'`);
  await expect(`select (public.groq_request_take_for('${id(90)}')->>'used')::int`, 1);
  // A paid plan with no payment evidence gets the free cap.
  await exec(
    `insert into public.user_plans values('${id(70)}','ultimate') on conflict(user_id) do update set plan_slug='ultimate'`,
  );
  await exec("update public.plans set max_groq_requests=1000 where slug='ultimate'");
  await expect(`select (public.groq_request_take_for('${id(70)}')->>'limit')::int`, 2);
  await expect(
    `select not has_function_privilege('authenticated','public.groq_request_take_for(uuid)','EXECUTE') and has_function_privilege('authenticated','public.groq_request_take()','EXECUTE') and not has_table_privilege('authenticated','public.groq_request_usage','SELECT')`,
  );
  // One voice time for calls and the whiteboard (20261127200000_voice_board_time.sql).
  const board = await readFile(
    new URL("../supabase/migrations/20261127200000_voice_board_time.sql", import.meta.url),
    "utf8",
  );
  await db.exec(board);
  await db.exec(board);
  await expect("select enabled from public.free_talk_config");
  await exec(
    "update public.plans set free_talk_seconds=120,free_talk_period='daily' where slug='starter'",
  );
  for (const n of [100, 101, 102, 103])
    await exec(`insert into auth.users values('${id(n)}',now())`);
  for (const [s, u] of [
    [201, 100],
    [202, 101],
    [203, 102],
  ])
    await exec(`insert into public.rita_v3_sessions values('${id(s)}','${id(u)}')`);
  const charge = (u, ms, ref, field = "charged") =>
    `select public.voice_board_charge('${id(u)}',${ms},'${ref}')->>'${field}'`;
  const left = (u) => `select (public.free_talk_budget('${id(u)}')->>'remainingSeconds')::int`;
  // A clip takes its exact length; the total counts up to the next second.
  await expect(left(100), 120);
  await expect(charge(100, 30500, "board-test-001", "leftMs"), "89500");
  await expect(left(100), 89);
  // The same clip is never charged twice, and another account cannot reuse its id.
  await expect(charge(100, 30500, "board-test-001", "repeat"), "true");
  await expect(
    `select count(*)::int from public.voice_board_charges where user_id='${id(100)}'`,
    1,
  );
  await denied(charge(101, 1000, "board-test-001"), "voice_board_invalid");
  // Never below zero: a clip longer than what is left is refused, exactly the rest is fine.
  await expect(charge(100, 89501, "board-test-002", "reason"), "exhausted");
  await expect(charge(100, 89500, "board-test-003"), "true");
  await expect(left(100), 0);
  await expect(charge(100, 1, "board-test-004", "reason"), "exhausted");
  await denied(`select public.free_talk_reserve('${id(100)}','${id(201)}')`, "free_talk_exhausted");
  // An open call holds all the time; after it ends, the board gets only what the call left.
  await expect(
    `select (public.free_talk_reserve('${id(101)}','${id(202)}')->>'reservedSeconds')::int`,
    120,
  );
  await expect(charge(101, 1000, "board-test-101", "reason"), "call");
  await exec(
    `select public.free_talk_claim('${id(202)}');select public.free_talk_bind('${id(202)}','call');`,
  );
  await exec(
    `update public.free_talk_sessions set created_at=clock_timestamp()-interval '39.2 seconds' where id='${id(202)}'`,
  );
  await exec(`select public.free_talk_settle('${id(202)}')`);
  await expect(`select charged_seconds from public.free_talk_sessions where id='${id(202)}'`, 40);
  await expect(charge(101, 80000, "board-test-102", "leftMs"), "0");
  await expect(charge(101, 1, "board-test-103", "reason"), "exhausted");
  // Board first: a call then only gets the rest.
  await exec(charge(102, 59001, "board-test-201"));
  await expect(
    `select (public.free_talk_reserve('${id(102)}','${id(203)}')->>'reservedSeconds')::int`,
    60,
  );
  // Simultaneous clips cannot both take the last seconds.
  const race = await Promise.allSettled(
    [1, 2, 3].map((n) =>
      parallelBoard
        ? parallelBoard(103, 70000, `board-race-00${n}`)
        : exec(charge(103, 70000, `board-race-00${n}`)),
    ),
  );
  assert.equal(
    race.filter(
      (r) =>
        r.status === "fulfilled" && Object.values(r.value.rows?.[0] ?? r.value[0])[0] === "true",
    ).length,
    1,
  );
  checks++;
  await denied(charge(103, 0, "board-test-501"), "voice_board_invalid");
  await denied(charge(103, 600001, "board-test-502"), "voice_board_invalid");
  // Yesterday's clips do not count today.
  await exec(
    `update public.voice_board_charges set period_key='2000-01-01' where user_id='${id(100)}'`,
  );
  await expect(left(100), 120);
  for (const role of ["anon", "authenticated"]) {
    await exec("set role " + role);
    await denied(charge(100, 10, "board-test-601"), "permission denied");
    await denied("select * from public.voice_board_charges", "permission denied");
    await exec("reset role");
  }
  // One plan rule for requests and voice time (20261128020000_groq_voice_plan_quotas.sql).
  const quotas = await readFile(
    new URL("../supabase/migrations/20261128020000_groq_voice_plan_quotas.sql", import.meta.url),
    "utf8",
  );
  await db.exec(quotas);
  await db.exec(quotas);
  // Plans without a number get one; numbers already set are kept.
  await expect("select max_groq_requests from public.plans where slug='pro'", 1000);
  await expect("select max_groq_requests from public.plans where slug='starter'", 2);
  await expect("select count(*)::int from public.plans where max_groq_requests is null", 0);
  for (let n = 300; n <= 307; n++) await exec(`insert into auth.users values('${id(n)}',now())`);
  await exec(`insert into public.user_roles values('${id(300)}','admin')`);
  const take = (u, field = "used") =>
    `select public.groq_request_take_for('${id(u)}')->>'${field}'`;
  const status = (u, field = "used") =>
    `select public.groq_request_status_for('${id(u)}')->>'${field}'`;
  const plan = (u) => `select public.quota_plan_slug('${id(u)}')`;
  // Admin: no limit on either, nothing counted.
  await expect(take(300, "unlimited"), "true");
  await expect(status(300, "unlimited"), "true");
  await expect(`select count(*)::int from public.groq_request_usage where user_id='${id(300)}'`, 0);
  await expect(`select public.free_talk_budget('${id(300)}')->>'unlimited'`, "true");
  // A plan's number is exact, and reading what is left takes nothing.
  await exec("update public.plans set max_groq_requests=3 where slug='starter'");
  await expect(status(301), "0");
  await expect(take(301, "left"), "2");
  await exec(take(301));
  await exec(take(301));
  await denied(take(301), "groq_requests_used");
  await expect(status(301), "3");
  await expect(status(301), "3");
  await expect(status(301, "left"), "0");
  // A new month starts empty.
  await exec(`update public.groq_request_usage set period='2000-01' where user_id='${id(301)}'`);
  await expect(status(301), "0");
  // A paid plan without proof gets the free plan for both (no voice error any more).
  await exec(`insert into public.user_plans values('${id(302)}','pro')`);
  await expect(plan(302), "starter");
  await expect(status(302, "limit"), "3");
  await expect(`select public.free_talk_budget('${id(302)}')->>'plan'`, "starter");
  // Test payments never count; a live, active subscription does.
  await exec(
    `insert into public.subscriptions values('${id(302)}','pro','active',now()+interval '20 days','sandbox')`,
  );
  await expect(plan(302), "starter");
  await exec(
    `insert into public.subscriptions values('${id(302)}','pro','active',now()+interval '20 days','live')`,
  );
  await expect(plan(302), "pro");
  await expect(take(302, "limit"), "1000");
  await expect(`select public.free_talk_budget('${id(302)}')->>'plan'`, "pro");
  const live302 = `update public.subscriptions set %s where user_id='${id(302)}' and environment='live'`;
  // One day of grace for a late renewal message, not two.
  await exec(live302.replace("%s", "current_period_end=now()-interval '12 hours'"));
  await expect(plan(302), "pro");
  await exec(live302.replace("%s", "current_period_end=now()-interval '2 days'"));
  await expect(plan(302), "starter");
  await exec(
    live302.replace("%s", "current_period_end=now()+interval '20 days',status='past_due'"),
  );
  await expect(plan(302), "starter");
  await exec(live302.replace("%s", "status='canceled'"));
  await expect(plan(302), "starter");
  await exec(live302.replace("%s", "status='trialing'"));
  await expect(plan(302), "pro");
  await exec(live302.replace("%s", "plan_slug='study'"));
  await expect(plan(302), "starter");
  // An admin grant counts while it is in force.
  await exec(`insert into public.user_plans values('${id(303)}','ultimate')`);
  await exec(
    `insert into public.manual_plan_grants(user_id,plan_slug) values('${id(303)}','ultimate')`,
  );
  await expect(plan(303), "ultimate");
  await exec(`update public.manual_plan_grants set revoked_at=now() where user_id='${id(303)}'`);
  await expect(plan(303), "starter");
  await exec(
    `update public.manual_plan_grants set revoked_at=null,starts_at=now()-interval '1 day',expires_at=now()-interval '1 minute' where user_id='${id(303)}'`,
  );
  await expect(plan(303), "starter");
  // A one-time purchase counts when it was live.
  await exec(`insert into public.user_plans values('${id(304)}','boost')`);
  await exec(`insert into public.plan_credit_grants values('${id(304)}','boost','sandbox')`);
  await expect(plan(304), "starter");
  await exec(`insert into public.plan_credit_grants values('${id(304)}','boost','live')`);
  await expect(plan(304), "boost");
  // A plan that no longer exists: the free plan. A plan with 0 requests: none.
  await exec(`insert into public.user_plans values('${id(305)}','ghost')`);
  await expect(plan(305), "starter");
  await exec(
    "insert into public.plans(slug,price_cents,max_groq_requests) values('zero',0,0) on conflict do nothing",
  );
  await exec(`insert into public.user_plans values('${id(306)}','zero')`);
  await denied(take(306), "groq_requests_used");
  // Fifty requests at the same moment never pass the number.
  await exec("update public.plans set max_groq_requests=20 where slug='starter'");
  const burst = await Promise.allSettled(
    Array.from({ length: 50 }, () => (parallelTake ? parallelTake(307) : exec(take(307)))),
  );
  assert.equal(burst.filter((r) => r.status === "fulfilled").length, 20);
  checks++;
  await expect(`select used from public.groq_request_usage where user_id='${id(307)}'`, 20);
  // Who may call what: learners only their own take and status.
  await expect(
    `select not has_function_privilege('authenticated','public.quota_plan_slug(uuid)','EXECUTE') and not has_function_privilege('authenticated','public.groq_request_status_for(uuid)','EXECUTE') and has_function_privilege('authenticated','public.groq_request_status()','EXECUTE') and not has_function_privilege('anon','public.groq_request_status()','EXECUTE') and has_function_privilege('authenticated','public.groq_request_take()','EXECUTE') and not has_function_privilege('authenticated','public.free_talk_budget(uuid)','EXECUTE')`,
  );
  for (const role of ["anon", "authenticated"]) {
    await exec("set role " + role);
    await denied(status(301), "permission denied");
    await denied(plan(301), "permission denied");
    await denied("select * from public.groq_request_usage", "permission denied");
    await exec("reset role");
  }
  // Emith speed limit and the learner's own voice time (20261130090000_emith_rate_limit_own_budget.sql).
  const speed = await readFile(
    new URL(
      "../supabase/migrations/20261130090000_emith_rate_limit_own_budget.sql",
      import.meta.url,
    ),
    "utf8",
  );
  await db.exec(speed);
  await db.exec(speed);
  checks++;
  await exec("update public.plans set max_groq_requests=1000 where slug='starter'");
  for (let n = 400; n <= 404; n++) await exec(`insert into auth.users values('${id(n)}',now())`);
  const used = (u) =>
    `select coalesce((select used from public.groq_request_usage where user_id='${id(u)}'),0)`;
  const logged = (u) =>
    `select count(*)::int from public.groq_request_log where user_id='${id(u)}'`;
  const slowWait = async (u) => {
    try {
      await exec(take(u));
    } catch (e) {
      assert.match(e.message, /groq_requests_slow_down/);
      checks++;
      return Number(e.detail);
    }
    throw new Error("expected groq_requests_slow_down");
  };
  // 15 in a minute pass; the 16th waits and is not counted against the month.
  for (let i = 1; i <= 15; i++) await expect(take(400), String(i));
  const wait = await slowWait(400);
  assert.ok(wait >= 1 && wait <= 60, `minute wait ${wait}`);
  checks++;
  await expect(used(400), 15);
  await expect(logged(400), 15);
  // Once a minute has passed, it goes ahead again.
  await exec(
    `update public.groq_request_log set at=at-interval '61 seconds' where user_id='${id(400)}'`,
  );
  await expect(take(400), "16");
  // 250 in an hour: the 251st waits even when the last minute was quiet.
  await exec(
    `insert into public.groq_request_log select '${id(401)}', now()-interval '30 minutes'+g*interval '1 second' from generate_series(1,249) g`,
  );
  await expect(take(401), "1");
  const hourWait = await slowWait(401);
  assert.ok(hourWait > 60 && hourWait <= 3600, `hour wait ${hourWait}`);
  checks++;
  // Requests older than an hour no longer count, and are cleared.
  await exec(
    `update public.groq_request_log set at=at-interval '2 hours' where user_id='${id(401)}'`,
  );
  await expect(take(401), "2");
  await expect(logged(401), 1);
  // Admins: no speed limit, nothing logged.
  for (let i = 0; i < 40; i++) await expect(take(300, "unlimited"), "true");
  await expect(logged(300), 0);
  // Forty requests at the same moment: exactly fifteen pass.
  const rush = await Promise.allSettled(
    Array.from({ length: 40 }, () => (parallelTake ? parallelTake(402) : exec(take(402)))),
  );
  assert.equal(rush.filter((r) => r.status === "fulfilled").length, 15);
  checks++;
  await expect(used(402), 15);
  // The month's number still wins when it is lower.
  await exec("update public.plans set max_groq_requests=3 where slug='starter'");
  for (let i = 1; i <= 3; i++) await expect(take(403), String(i));
  await denied(take(403), "groq_requests_used");
  await expect(logged(403), 3);
  // Several requests at once: «ترجم الصفحة» is 10 (20261130190000_emith_request_amounts.sql).
  const amounts = await readFile(
    new URL("../supabase/migrations/20261130190000_emith_request_amounts.sql", import.meta.url),
    "utf8",
  );
  await db.exec(amounts);
  await db.exec(amounts);
  checks++;
  await exec("update public.plans set max_groq_requests=1000 where slug='starter'");
  for (let n = 410; n <= 413; n++) await exec(`insert into auth.users values('${id(n)}',now())`);
  const many = (u, n, field = "used") =>
    `select public.groq_request_take_for('${id(u)}', ${n})->>'${field}'`;
  await expect(many(410, 10), "10");
  await expect(used(410), 10);
  await expect(logged(410), 10);
  // Ten more would make 20 in a minute: refused whole, nothing counted, with a wait.
  try {
    await exec(many(410, 10));
    throw new Error("expected groq_requests_slow_down");
  } catch (e) {
    assert.match(e.message, /groq_requests_slow_down/);
    assert.ok(Number(e.detail) >= 1 && Number(e.detail) <= 60, `wait ${e.detail}`);
    checks++;
  }
  await expect(used(410), 10);
  await expect(logged(410), 10);
  // Single requests still count one, and fit beside them.
  for (let i = 11; i <= 15; i++) await expect(take(410), String(i));
  await denied(take(410), "groq_requests_slow_down");
  // The month's number: ten more do not fit in 12, so none is taken; one still does.
  await exec("update public.plans set max_groq_requests=12 where slug='starter'");
  await expect(many(411, 10), "10");
  await exec(
    `update public.groq_request_log set at=at-interval '61 seconds' where user_id='${id(411)}'`,
  );
  await denied(many(411, 10), "groq_requests_used");
  await expect(used(411), 10);
  await expect(logged(411), 10);
  await expect(take(411), "11");
  // Amounts from 1 to 20 only.
  await denied(many(412, 0), "groq_requests_bad_amount");
  await denied(many(412, 21), "groq_requests_bad_amount");
  await expect(used(412), 0);
  // Admins: unlimited, nothing logged.
  await expect(many(300, 10, "unlimited"), "true");
  await expect(logged(300), 0);
  // Who may call what.
  await expect(
    `select has_function_privilege('authenticated','public.groq_request_take_many(integer)','EXECUTE') and not has_function_privilege('anon','public.groq_request_take_many(integer)','EXECUTE') and not has_function_privilege('authenticated','public.groq_request_take_for(uuid, integer)','EXECUTE') and not has_function_privilege('authenticated','public.groq_request_take_for(uuid)','EXECUTE')`,
  );
  await exec("update public.plans set max_groq_requests=1000 where slug='starter'");
  // Top-ups and boards in calls (20261204100000_emith_topups_board_requests.sql).
  await exec(
    "insert into public.plans(slug,price_cents,max_groq_requests) values('uzyra',2300,1000),('uzyra_plus',3000,1500),('uzyra_pro',4000,2000),('uzyra_max',5000,3000),('books_reader',1700,10000) on conflict (slug) do nothing",
  );
  const topups = await readFile(
    new URL(
      "../supabase/migrations/20261204100000_emith_topups_board_requests.sql",
      import.meta.url,
    ),
    "utf8",
  );
  await db.exec(topups);
  await db.exec(topups);
  checks++;
  await expect("select max_groq_requests from public.plans where slug='uzyra'", 500);
  await expect("select max_groq_requests from public.plans where slug='uzyra_plus'", 750);
  await expect("select max_groq_requests from public.plans where slug='uzyra_pro'", 1000);
  await expect("select max_groq_requests from public.plans where slug='uzyra_max'", 1500);
  await expect("select max_groq_requests from public.plans where slug='books_reader'", 10000);
  await expect("select max_groq_requests from public.plans where slug='starter'", 1000);
  await expect("select requests from public.emith_packs where slug='emith_250'", 250);
  await expect("select price_cents from public.emith_packs where slug='emith_250'", 300);
  for (let n = 420; n <= 423; n++) await exec(`insert into auth.users values('${id(n)}',now())`);
  const emithStatus = (u, field) =>
    `select public.groq_request_status_for('${id(u)}')->>'${field}'`;
  const packGrant = (u, tx, env = "live", field = "bought") =>
    `select public.emith_pack_grant('${id(u)}','emith_250','${tx}','${env}')->>'${field}'`;
  // A sandbox payment is recorded but adds nothing; a live one adds 250, once per payment.
  await expect(packGrant(420, "txn_sandbox_1", "sandbox"), "0");
  await expect(packGrant(420, "txn_live_1"), "250");
  await expect(packGrant(420, "txn_live_1", "live", "granted"), "false");
  await expect(emithStatus(420, "bought"), "250");
  await denied(
    `select public.emith_pack_grant('${id(420)}','nope','txn_x_1','live')`,
    "emith_pack_unknown",
  );
  await denied(
    `select public.emith_pack_grant('${id(420)}','emith_250','txn_x_2','test')`,
    "emith_pack_bad_environment",
  );
  // The month's own first, then bought ones: 3 a month and 5 asked is 3 + 2 bought.
  await exec("update public.plans set max_groq_requests=3 where slug='starter'");
  await expect(many(420, 5), "3");
  await expect(emithStatus(420, "left"), "0");
  await expect(emithStatus(420, "bought"), "248");
  await expect(take(420, "bought"), "247");
  // Bought credits and their usage survive both old purchase dates and monthly resets.
  await exec(
    `update public.emith_pack_purchases set created_at='2000-01-01' where user_id='${id(420)}'`,
  );
  await exec(`update public.groq_request_usage set period='2000-01' where user_id='${id(420)}'`);
  await expect(emithStatus(420, "left"), "3");
  await expect(emithStatus(420, "bought"), "247");
  // Nothing bought: the month's end is the end, and the status says none are bought.
  for (let i = 1; i <= 3; i++) await expect(take(421), String(i));
  await denied(take(421), "groq_requests_used");
  await expect(emithStatus(421, "bought"), "0");
  // Too few bought for all of it: none is taken.
  await expect(packGrant(422, "txn_live_2"), "250");
  await exec(`insert into public.emith_bought_usage values('${id(422)}',249,now())`);
  for (let i = 1; i <= 3; i++) await expect(take(422), String(i));
  await denied(many(422, 2), "groq_requests_used");
  await expect(emithStatus(422, "bought"), "1");
  // A board in a call: 5 each, once per board, never refused, no speed limit.
  await exec(`insert into public.rita_v3_sessions values('${id(430)}','${id(423)}')`);
  await exec(
    `insert into public.free_talk_sessions(id,user_id,period_key,reserved_seconds,deadline,room_name) values('${id(430)}','${id(423)}','x',60,clock_timestamp()+interval '10 minutes','uzq-${"a".repeat(32)}')`,
  );
  const boardTake = (s, ref, field) =>
    `select public.emith_board_take('${id(s)}','${ref}',5)->>'${field}'`;
  await expect(boardTake(430, "board-ref-1", "taken"), "3");
  await expect(boardTake(430, "board-ref-1", "repeated"), "true");
  await expect(boardTake(430, "board-ref-1", "taken"), "3");
  await expect(emithStatus(423, "left"), "0");
  await expect(boardTake(430, "board-ref-1", "boardsOff"), "true");
  await expect(boardTake(430, "board-ref-2", "taken"), "0");
  await expect(packGrant(423, "txn_live_3"), "250");
  await expect(boardTake(430, "board-ref-3", "taken"), "5");
  await expect(boardTake(430, "board-ref-3", "bought"), "245");
  await expect(boardTake(430, "board-ref-3", "boardsOff"), "false");
  for (let i = 0; i < 20; i++) await expect(boardTake(430, `board-ref-burst-${i}`, "taken"), "5");
  await expect(emithStatus(423, "bought"), "145");
  await expect(logged(423), 0);
  await denied(
    `select public.emith_board_take('${id(431)}','board-ref-x',5)`,
    "emith_board_no_session",
  );
  await denied(`select public.emith_board_take('${id(430)}','short',5)`, "emith_board_bad_ref");
  await exec(`insert into public.rita_v3_sessions values('${id(432)}','${id(300)}')`);
  await exec(
    `insert into public.free_talk_sessions(id,user_id,period_key,reserved_seconds,deadline,room_name) values('${id(432)}','${id(300)}','x',60,clock_timestamp()+interval '10 minutes','uzq-${"b".repeat(32)}')`,
  );
  await expect(boardTake(432, "board-ref-admin", "unlimited"), "true");
  // Top-ups in any amount (20261210150000_emith_top_up_any_amount.sql): steps of 250 in one payment.
  const anyAmount = await readFile(
    new URL("../supabase/migrations/20261210150000_emith_top_up_any_amount.sql", import.meta.url),
    "utf8",
  );
  await db.exec(anyAmount);
  await db.exec(anyAmount);
  checks++;
  await expect("select max_quantity from public.emith_packs where slug='emith_250'", 20);
  await exec(`insert into auth.users values('${id(424)}',now())`);
  const packSteps = (u, tx, steps, field = "bought") =>
    `select public.emith_pack_grant('${id(u)}','emith_250','${tx}','live',${steps})->>'${field}'`;
  // Four steps in one payment: 1,000 requests, once per payment.
  await expect(packSteps(424, "txn_steps_1", 4), "1000");
  await expect(packSteps(424, "txn_steps_1", 4, "granted"), "false");
  await expect(
    `select quantity from public.emith_pack_purchases where transaction_id='txn_steps_1'`,
    4,
  );
  // Buying again adds on top; a call without a quantity is one step.
  await expect(
    `select public.emith_pack_grant('${id(424)}','emith_250','txn_steps_2','live')->>'bought'`,
    "1250",
  );
  await expect(packSteps(424, "txn_steps_3", 20), "6250");
  await denied(packSteps(424, "txn_steps_4", 21), "emith_pack_bad_quantity");
  await denied(packSteps(424, "txn_steps_5", 0), "emith_pack_bad_quantity");
  await expect(emithStatus(424, "bought"), "6250");
  // Who may call what: all of it is the server's.
  await expect(
    `select not has_function_privilege('authenticated','public.emith_board_take(uuid, text, integer)','EXECUTE') and not has_function_privilege('authenticated','public.emith_pack_grant(uuid, text, text, text, integer)','EXECUTE') and not has_function_privilege('anon','public.emith_pack_grant(uuid, text, text, text, integer)','EXECUTE') and not has_function_privilege('authenticated','public.emith_bought_left(uuid)','EXECUTE') and not has_table_privilege('authenticated','public.emith_pack_purchases','SELECT') and not has_table_privilege('anon','public.emith_packs','SELECT')`,
  );
  await exec("update public.plans set max_groq_requests=1000 where slug='starter'");
  // Voice time with the learner's own sign-in: the same numbers as the server's reading.
  await exec(
    "create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$",
  );
  await exec("grant usage on schema auth to authenticated, anon");
  await exec("grant execute on function auth.uid() to authenticated, anon");
  await exec(`set request.jwt.claim.sub = '${id(404)}'`);
  await expect(
    `select public.free_talk_budget_mine() - 'serverNow' = public.free_talk_budget('${id(404)}') - 'serverNow'`,
  );
  await exec(`set request.jwt.claim.sub = '${id(300)}'`);
  await expect("select public.free_talk_budget_mine()->>'unlimited'", "true");
  await exec("set request.jwt.claim.sub = ''");
  await denied("select public.free_talk_budget_mine()", "free_talk_signed_out");
  // Who may call what.
  await expect(
    `select has_function_privilege('authenticated','public.free_talk_budget_mine()','EXECUTE') and not has_function_privilege('anon','public.free_talk_budget_mine()','EXECUTE') and not has_function_privilege('authenticated','public.groq_request_take_for(uuid)','EXECUTE') and not has_table_privilege('authenticated','public.groq_request_log','SELECT')`,
  );
  await exec("set role authenticated");
  await exec(`set request.jwt.claim.sub = '${id(404)}'`);
  await expect("select public.free_talk_budget_mine() ? 'limitSeconds'");
  await denied("select * from public.groq_request_log", "permission denied");
  await exec("reset role");
  console.log(
    `PASS: ${checks} database quota checks (${isolatedUrl ? "PostgreSQL with independent concurrent connections" : "isolated PGlite; parallel requests serialized by runtime"}).`,
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
