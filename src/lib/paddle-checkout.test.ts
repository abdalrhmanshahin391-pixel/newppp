import { test } from "node:test";
import assert from "node:assert/strict";
import { money, planPriceId, totalsFromEvent } from "./paddle-checkout.ts";

test("a monthly plan uses its monthly price; yearly only when asked and set", () => {
  const plan = { paddle_price_monthly: "pri_m", paddle_price_yearly: null };
  assert.equal(planPriceId(plan, "three_months"), "pri_m");
  assert.equal(planPriceId(plan, "yearly"), "pri_m");
  assert.equal(planPriceId({ ...plan, paddle_price_yearly: "pri_y" }, "yearly"), "pri_y");
  assert.equal(planPriceId({ paddle_price_monthly: " " }, null), null);
});

test("a lifetime pack uses its one-time price only", () => {
  assert.equal(
    planPriceId({ billing_kind: "lifetime", paddle_price_once: "pri_o", paddle_price_monthly: "pri_m" }),
    "pri_o",
  );
  assert.equal(planPriceId({ billing_kind: "lifetime", paddle_price_monthly: "pri_m" }), null);
});

test("totals come from Paddle.js events in decimal amounts, with the accepted code", () => {
  const t = totalsFromEvent({
    currency_code: "usd",
    totals: { subtotal: 30, discount: 3, tax: "2.43", total: 29.43 },
    discount: { code: "WELCOME10" },
  });
  assert.deepEqual(t, {
    currency: "USD",
    subtotal: 30,
    discount: 3,
    tax: 2.43,
    total: 29.43,
    discountCode: "WELCOME10",
  });
  assert.equal(totalsFromEvent({ items: [] }), null);
  assert.equal(totalsFromEvent(null), null);
  assert.equal(totalsFromEvent({ totals: { total: 23 } })?.discountCode, null);
});

test("money shows two decimals and the currency sign", () => {
  assert.equal(money(23), "$23.00");
  assert.equal(money(3, "EUR"), "€3.00");
  assert.equal(money(-3), "−$3.00");
  assert.equal(money(5, "SEK"), "SEK 5.00");
});
