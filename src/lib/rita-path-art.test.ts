import assert from "node:assert/strict";
import test from "node:test";
import { ART_PALETTE, guideArtSvg, stopArtSvg, stopMood, type ArtKind } from "./rita-path-art.ts";

const KINDS = Object.keys(ART_PALETTE) as ArtKind[];

test("a stop's eyes follow its state", () => {
  assert.equal(stopMood({ state: "done" }), "happy");
  assert.equal(stopMood({ state: "current" }), "awake");
  assert.equal(stopMood({ state: "open" }), "awake");
  assert.equal(stopMood({ state: "locked" }), "sleep");
  assert.equal(stopMood({}), "awake");
  assert.equal(stopMood({ empty: true }), "sleep");
  assert.equal(stopMood({ finished: true }), "happy");
  // Editing passes no state: every stop is drawn awake.
  assert.equal(stopMood({ state: null }), "awake");
});

test("every kind is drawn in every mood, with its own colours and the white backing", () => {
  for (const kind of KINDS) {
    for (const mood of ["sleep", "awake", "happy"] as const) {
      const svg = stopArtSvg(kind, mood, { level: "A1" });
      assert.match(svg, /^<svg class="lpa" /);
      assert.ok(svg.endsWith("</svg>"));
      assert.ok(svg.includes(`data-kind="${kind}"`) && svg.includes(`data-mood="${mood}"`));
      assert.ok(svg.includes(`--b:${ART_PALETTE[kind].base}`));
      assert.ok(svg.includes('aria-hidden="true"'));
      assert.ok(!/NaN|undefined/.test(svg), `${kind} ${mood}`);
      // Only awake eyes blink; asleep eyes are one closed stroke.
      assert.equal(svg.includes("lpa-blink"), mood === "awake", `${kind} ${mood}`);
    }
  }
});

test("the finish flag only ever shows a CEFR level", () => {
  assert.ok(stopArtSvg("finish", "awake", { level: "B2" }).includes(">B2</text>"));
  const odd = stopArtSvg("finish", "awake", { level: '<img src=x onerror="alert(1)">' });
  assert.ok(!odd.includes("<img") && !odd.includes("<text"));
  // A finished level turns its flag gold.
  assert.ok(stopArtSvg("finish", "happy", { level: "A1" }).includes('fill="#f5b82e"'));
});

test("a done quiz bulb lights up; numbers stay short", () => {
  assert.ok(stopArtSvg("quiz", "happy").includes('fill="#ffe27a"'));
  assert.ok(!stopArtSvg("quiz", "awake").includes('fill="#ffe27a"'));
  for (const kind of KINDS) {
    assert.ok(!/\d\.\d{3,}/.test(stopArtSvg(kind, "awake")), kind);
  }
  assert.match(guideArtSvg(), /^<svg class="lpa-guide"[\s\S]*<\/svg>$/);
});
