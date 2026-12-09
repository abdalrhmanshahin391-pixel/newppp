import assert from "node:assert/strict";
import { test } from "node:test";
import { packPages, pageSlides, type GuidePart } from "./guide-pages.ts";

// Four slides with one or two parts each, as a lesson guide arrives from its writer.
const PARTS: GuidePart[] = [
  { slide: 0, height: 60 }, // the intro
  { slide: 0, height: 180 }, // Form: a small table
  { slide: 1, height: 220 },
  { slide: 2, height: 150 },
  { slide: 2, height: 120 },
  { slide: 3, height: 200 },
];
const TITLES = [40, 40, 40, 40];

test("a tall pane shows the whole guide on one page", () => {
  assert.deepEqual(packPages(PARTS, TITLES, 5000), [[0, 1, 2, 3, 4, 5]]);
});

test("the pane fills with as many parts as fit, then the next page", () => {
  // Page 1: title 40 + 60 + 180 + title 40 + 220 = 540; the next part needs 40 + 150.
  assert.deepEqual(packPages(PARTS, TITLES, 560), [
    [0, 1, 2],
    [3, 4, 5],
  ]);
});

test("a slide split over two pages shows its title on both", () => {
  // 40 + 150 = 190 fits 200, then 120 does not: slide 2 goes on, with its title counted again.
  assert.deepEqual(packPages(PARTS.slice(3, 5), [0, 0, 40], 200), [[0], [1]]);
  assert.deepEqual(packPages(PARTS.slice(3, 5), [0, 0, 40], 310), [[0, 1]]);
});

test("a part taller than a page gets a page of its own; no page is ever empty", () => {
  const parts: GuidePart[] = [
    { slide: 0, height: 100 },
    { slide: 1, height: 900 },
    { slide: 2, height: 100 },
  ];
  assert.deepEqual(packPages(parts, [20, 20, 20], 400), [[0], [1], [2]]);
  assert.deepEqual(packPages([], TITLES, 400), []);
});

test("a list goes on over the next page between two lines, its heading shown again", () => {
  // Slide 0: a table (one part), then slide 1: a list of four lines (section 7, heading 50).
  const parts: GuidePart[] = [
    { slide: 0, height: 200 },
    { slide: 1, height: 60, group: 7 },
    { slide: 1, height: 60, group: 7 },
    { slide: 1, height: 60, group: 7 },
    { slide: 1, height: 60, group: 7 },
  ];
  const heads: number[] = [];
  heads[7] = 50;
  // 40 + 200, then 40 + 50 + 60 + 60 = 450: two lines fit under the table, two go on.
  assert.deepEqual(packPages(parts, [40, 40], 460, heads), [
    [0, 1, 2],
    [3, 4],
  ]);
  // Without lines the whole list would wait for the next page and leave the first half empty.
  assert.deepEqual(
    packPages(
      [
        { slide: 0, height: 200 },
        { slide: 1, height: 290 },
      ],
      [40, 40],
      460,
    ),
    [[0], [1]],
  );
});

test("with nothing to measure against, one page per slide as before", () => {
  assert.deepEqual(packPages(PARTS, TITLES, 0), [[0, 1], [2], [3, 4], [5]]);
  assert.deepEqual(packPages(PARTS, TITLES, Number.NaN), [[0, 1], [2], [3, 4], [5]]);
});

test("the switcher names each slide on a page once", () => {
  assert.deepEqual(pageSlides(PARTS, [0, 1, 2]), [0, 1]);
  assert.deepEqual(pageSlides(PARTS, [3, 4, 5]), [2, 3]);
});
