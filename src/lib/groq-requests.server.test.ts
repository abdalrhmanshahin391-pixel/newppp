import assert from "node:assert/strict";
import test from "node:test";
import {
  GROQ_REQUESTS_UNAVAILABLE_TEXT,
  GROQ_REQUESTS_USED_TEXT,
  groqSlowDownText,
  takeGroqRequestFor,
} from "./groq-requests.server.ts";

const client = (errors: unknown[], admin = false) => {
  let calls = 0;
  return {
    get calls() {
      return calls;
    },
    rpc: async () => ({ error: errors[calls++] ?? null }),
    from: () => ({
      select: () => ({
        eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: admin ? {} : null }) }) }),
      }),
    }),
  };
};

test("a request within the limits goes ahead", async () => {
  assert.deepEqual(await takeGroqRequestFor({ supabase: client([null]) }), { ok: true });
});

test("too many in a short time: wait, with the seconds from the database, and no retry", async () => {
  const supabase = client([{ message: "groq_requests_slow_down", details: "42" }]);
  const out = await takeGroqRequestFor({ supabase, userId: "u" });
  assert.equal(out.ok, false);
  assert.equal(!out.ok && out.reason, "slow");
  assert.match(!out.ok ? out.message : "", /42 ثانية/);
  assert.equal(supabase.calls, 1, "not asked twice");
});

test("the wait reads in seconds under a minute, in minutes above", () => {
  assert.match(groqSlowDownText(5), /5 ثانية/);
  assert.match(groqSlowDownText(60), /استنى دقيقة/);
  assert.match(groqSlowDownText(1500), /25 دقيقة/);
  assert.match(groqSlowDownText(Number.NaN), /استنى دقيقة/);
});

test("the month used up, and a counter that cannot be reached", async () => {
  const used = await takeGroqRequestFor({ supabase: client([{ message: "groq_requests_used" }]) });
  assert.deepEqual(used, { ok: false, reason: "used", message: GROQ_REQUESTS_USED_TEXT });
  const down = await takeGroqRequestFor({
    supabase: client([{ message: "x" }, { message: "x" }]),
    userId: "u",
  });
  assert.deepEqual(down, {
    ok: false,
    reason: "unavailable",
    message: GROQ_REQUESTS_UNAVAILABLE_TEXT,
  });
  // An admin is never held back, even then.
  const admin = await takeGroqRequestFor({
    supabase: client([{ message: "x" }, { message: "x" }], true),
    userId: "u",
  });
  assert.deepEqual(admin, { ok: true });
});
