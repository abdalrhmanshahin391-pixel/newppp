import assert from "node:assert/strict";
import test from "node:test";
import { EMITH_TOP_UP_HREF, emithAlertText, isEmithUsedUp } from "./emith-alerts.ts";
import { GROQ_REQUESTS_USED_TEXT } from "./groq-requests.ts";

test("a request turned away for used-up requests is recognised, however the page got it", () => {
  assert.equal(isEmithUsedUp({ ok: false, code: "groq_requests_used", message: "x" }), true);
  assert.equal(isEmithUsedUp({ ok: false, reason: "used", message: "x" }), true);
  assert.equal(
    isEmithUsedUp({ ok: false, code: "failed", message: GROQ_REQUESTS_USED_TEXT }),
    true,
  );
  assert.equal(isEmithUsedUp({ error: GROQ_REQUESTS_USED_TEXT }), true);
  assert.equal(isEmithUsedUp(new Error(GROQ_REQUESTS_USED_TEXT)), true);
  // Anything else is not.
  assert.equal(
    isEmithUsedUp({ ok: false, code: "failed", message: "يوزيوا مش متاحة هلأ." }),
    false,
  );
  assert.equal(isEmithUsedUp({ ok: true, text: "hello" }), false);
  assert.equal(isEmithUsedUp(new Error("network")), false);
  assert.equal(isEmithUsedUp(null), false);
  assert.equal(isEmithUsedUp("groq_requests_used"), false);
});

test("the used-up text says how to go on", () => {
  assert.match(GROQ_REQUESTS_USED_TEXT, /اشحن 250 طلب بـ\$3/);
  assert.match(GROQ_REQUESTS_USED_TEXT, /أول الشهر/);
});

test("the toast's words, in the page's language", () => {
  const low = emithAlertText("low", 1250, false);
  assert.match(low.title, /1,250 left/);
  assert.equal(low.action, "Top up");
  assert.match(emithAlertText("low", 90, true).title, /باقيلك ٩٠/);
  assert.equal(emithAlertText("out", 0, true).action, "اشحن");
  assert.match(emithAlertText("out", 0, false).title, /used up/);
});

test("the top-up button opens the checkout for the pack", () => {
  assert.equal(EMITH_TOP_UP_HREF, "/checkout?pack=emith_250");
});
