import assert from "node:assert/strict";
import test from "node:test";
import {
  basePixelRatio,
  canvasPixelRatio,
  FramePacer,
  PACER,
  QUALITY_STEPS,
} from "./render-quality.ts";

test("phones draw at 1.5 at most, tablets and computers at 2, never under 1", () => {
  assert.equal(basePixelRatio({ dpr: 2.625, coarse: true, shortSide: 412 }), 1.5, "a 3x phone");
  assert.equal(basePixelRatio({ dpr: 3, coarse: true, shortSide: 390 }), 1.5);
  assert.equal(basePixelRatio({ dpr: 2, coarse: true, shortSide: 820 }), 2, "an iPad");
  assert.equal(basePixelRatio({ dpr: 2, coarse: false, shortSide: 900 }), 2, "a laptop");
  assert.equal(basePixelRatio({ dpr: 1.25, coarse: true, shortSide: 360 }), 1.25);
  assert.equal(basePixelRatio({ dpr: 0.9, coarse: false, shortSide: 1080 }), 1);
  assert.equal(canvasPixelRatio(1.5, 0.65), 1, "never under 1");
  assert.equal(canvasPixelRatio(2, 0.8), 1.6);
});

const feed = (pacer: FramePacer, ms: number, n: number) => {
  let changed = 0;
  for (let i = 0; i < n; i++) if (pacer.sample(ms)) changed += 1;
  return changed;
};

test("dropped frames step the resolution down, one step at a time", () => {
  const pacer = new FramePacer();
  assert.equal(pacer.scale, 1);
  // A 60 Hz phone dropping every other frame: 16.7 ms and 33 ms frames mixed.
  let changes = 0;
  for (let i = 0; i < 240; i++) if (pacer.sample(i % 2 ? 34 : 16.7)) changes += 1;
  assert.ok(changes >= 1, "stepped down");
  assert.ok(pacer.scale < 1);
  assert.ok(pacer.scale >= QUALITY_STEPS.at(-1)!, "never below the last step");
});

test("a device that holds animations at 30 fps is not slow (iOS Low Power Mode)", () => {
  const pacer = new FramePacer();
  assert.equal(feed(pacer, 33.4, 600), 0);
  assert.equal(pacer.scale, 1);
  // 120 Hz and 60 Hz screens running smoothly stay at full resolution too.
  assert.equal(feed(new FramePacer(), 8.3, 900), 0);
  assert.equal(feed(new FramePacer(), 16.7, 600), 0);
});

test("once frames are smooth again for a while, the resolution steps back up", () => {
  const pacer = new FramePacer();
  for (let i = 0; i < 300; i++) pacer.sample(i % 2 ? 40 : 16.7);
  const low = pacer.scale;
  assert.ok(low < 1);
  // Smooth for less than the wait: stays down.
  feed(pacer, 16.7, Math.floor(PACER.upAfterMs / 16.7 / 2));
  assert.equal(pacer.scale, low, "not straight back up");
  feed(pacer, 16.7, 2000);
  assert.ok(pacer.scale > low, "back up after a smooth stretch");
});

test("gaps (a paused loop, a hidden tab) are not frames", () => {
  const pacer = new FramePacer();
  feed(pacer, 16.7, 100);
  assert.equal(pacer.sample(5000), false);
  assert.equal(pacer.sample(0), false);
  assert.equal(pacer.sample(Number.NaN), false);
  assert.equal(pacer.scale, 1);
});
