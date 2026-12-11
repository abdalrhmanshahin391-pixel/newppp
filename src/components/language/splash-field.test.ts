import assert from "node:assert/strict";
import test from "node:test";
import { SPLASH_RINGS, echoRing, fieldStillAt, ringsAt } from "./splash-field.ts";

test("no ring before the first starts or after the last has gone", () => {
  assert.deepEqual(ringsAt(0, 900), []);
  assert.deepEqual(ringsAt(fieldStillAt() + 0.001, 900), []);
});

test("a ring opens outwards and reaches past the far corner", () => {
  const first = SPLASH_RINGS[0];
  const early = ringsAt(first.start + 0.1, 900)[0];
  const late = ringsAt(first.start + first.duration * 0.99, 900)[0];
  assert.ok(early.radius < late.radius);
  assert.ok(late.radius > 900);
  assert.ok(late.strength < early.strength || early.strength < 1);
});

test("the echo keeps the field moving until it has gone too", () => {
  assert.ok(fieldStillAt(1.62) > fieldStillAt());
  assert.equal(fieldStillAt(1.62), 1.62 + echoRing(1.62).duration);
  const echo = ringsAt(2, 900, [echoRing(1.62)]);
  assert.equal(echo.length, 1);
});
