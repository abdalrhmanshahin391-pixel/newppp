import assert from "node:assert/strict";
import test from "node:test";
import {
  centsPerRequest,
  clampSteps,
  isPaidPlan,
  mainPack,
  maxSteps,
  packPrice,
  stepsTotal,
  topUpHref,
  type EmithPack,
} from "./emith-packs.ts";
import {
  EMITH_BOARD_REQUESTS,
  boughtLeft,
  groqRequestLevel,
  totalLeft,
  type GroqRequestStatus,
} from "./groq-requests.ts";

const pack: EmithPack = {
  slug: "emith_250",
  name: "Emith top-up",
  requests: 250,
  price_cents: 300,
  currency: "USD",
};

test("a top-up reads as its price and what one request costs", () => {
  assert.equal(packPrice(pack), "$3");
  assert.equal(packPrice({ price_cents: 250, currency: "USD" }), "$2.50");
  assert.equal(packPrice({ price_cents: 300, currency: "JOD" }), "JD 3");
  assert.equal(centsPerRequest(pack), "1.2¢");
  assert.equal(topUpHref(pack), "/checkout?pack=emith_250");
});

test("a top-up is bought in steps: 250 for $3, 500 for $6, up to the pack's most", () => {
  assert.equal(maxSteps(pack), 20);
  assert.equal(maxSteps({ max_quantity: 40 }), 40);
  assert.equal(maxSteps({ max_quantity: 500 }), 100);
  assert.equal(clampSteps(pack, 2), 2);
  assert.equal(clampSteps(pack, 0), 1);
  assert.equal(clampSteps(pack, 99), 20);
  assert.equal(clampSteps(pack, "4"), 4);
  assert.equal(clampSteps(pack, "x"), 1);
  assert.deepEqual(stepsTotal(pack, 2), { requests: 500, price_cents: 600, currency: "USD" });
  assert.equal(packPrice(stepsTotal(pack, 20)), "$60");
  assert.equal(topUpHref(pack, 1), "/checkout?pack=emith_250");
  assert.equal(topUpHref(pack, 4), "/checkout?pack=emith_250&qty=4");
});

test("the pack on sale is the first real one", () => {
  assert.equal(mainPack(undefined), null);
  assert.equal(mainPack([{ ...pack, price_cents: 0 }]), null);
  assert.equal(mainPack([pack, { ...pack, slug: "emith_600", requests: 600 }])?.slug, "emith_250");
});

test("only a paid plan may buy one", () => {
  assert.equal(isPaidPlan(null), false);
  assert.equal(isPaidPlan({ price_cents: 0, yearly_cents: 0, once_cents: 0 }), false);
  assert.equal(isPaidPlan({ price_cents: 2300 }), true);
  assert.equal(isPaidPlan({ price_cents: 0, once_cents: 900 }), true);
});

const month = (left: number, limit: number, bought?: number): GroqRequestStatus => ({
  unlimited: false,
  used: limit - left,
  limit,
  left,
  bought,
  period: "2026-12",
  resetsAt: null,
});

test("bought requests count towards what is left, and keep the learner going", () => {
  assert.equal(boughtLeft(month(0, 500)), 0);
  assert.equal(boughtLeft(month(0, 500, 250)), 250);
  assert.equal(totalLeft(month(120, 500, 250)), 370);
  assert.equal(totalLeft({ ...month(0, 500), unlimited: true }), null);
  // The month used up but 250 bought: not out.
  assert.equal(groqRequestLevel(month(0, 500, 250)), "ok");
  assert.equal(groqRequestLevel(month(0, 500, 0)), "out");
  assert.equal(groqRequestLevel(month(0, 500)), "out");
});

test("the warning starts at a fifth of the month left", () => {
  assert.equal(groqRequestLevel(month(101, 500)), "ok");
  assert.equal(groqRequestLevel(month(100, 500)), "low");
  assert.equal(groqRequestLevel(month(60, 500, 40)), "low");
  assert.equal(groqRequestLevel(month(1, 500)), "low");
});

test("a board in a call takes five requests", () => {
  assert.equal(EMITH_BOARD_REQUESTS, 5);
});
