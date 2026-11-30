import assert from "node:assert/strict";
import test from "node:test";
import {
  highlightErrorText,
  highlightProblem,
  holding,
  inBookOrder,
  joinNotes,
  layerText,
  overlapping,
  placeOnPage,
  planHighlight,
  quoteAt,
  type Highlight,
} from "./book-highlights.ts";

const h = (id: string, page: number, start: number, end: number, extra: Partial<Highlight> = {}) =>
  ({
    id,
    bookId: "b",
    page,
    start,
    end,
    quote: "q",
    color: "yellow",
    note: null,
    createdAt: "2026-11-30T10:00:00Z",
    updatedAt: "2026-11-30T10:00:00Z",
    ...extra,
  }) satisfies Highlight;

test("the layer text is the pieces one after another, as the text layer has them", () => {
  const runs: [string, number, number, number, number][] = [
    ["Occupy thyself with few", 0, 0, 1, 1],
    ["things, says the", 0, 0, 1, 1],
  ];
  assert.equal(layerText(runs), "Occupy thyself with fewthings, says the");
  // The words keep the page's own spaces.
  assert.equal(
    quoteAt(layerText(runs), 15, 29, "Occupy thyself with few\nthings, says the"),
    "with few things",
  );
});

test("overlap: highlights that share a letter, on the same page only", () => {
  const list = [h("a", 3, 10, 20), h("b", 3, 30, 40), h("c", 4, 10, 20)];
  assert.deepEqual(
    overlapping(list, 3, 15, 35).map((x) => x.id),
    ["a", "b"],
  );
  assert.deepEqual(overlapping(list, 3, 20, 30), [], "touching ends do not overlap");
  assert.equal(holding(list, 3, 12, 18)?.id, "a", "inside one highlight");
  assert.equal(holding(list, 3, 5, 18), null, "starting before it is not inside");
});

test("a new highlight joins the ones it touches; inside one it is that one", () => {
  const list = [
    h("a", 3, 10, 20, { note: "first" }),
    h("b", 3, 30, 40, { note: "second" }),
    h("c", 3, 50, 60),
  ];
  assert.deepEqual(planHighlight(list, 3, 15, 35), {
    start: 10,
    end: 40,
    replace: ["a", "b"],
    note: "first\n\nsecond",
    inside: null,
  });
  const inside = planHighlight(list, 3, 52, 55);
  assert.deepEqual(
    [inside.start, inside.end, inside.replace, inside.inside?.id],
    [50, 60, ["c"], "c"],
  );
  const fresh = planHighlight(list, 3, 70, 80);
  assert.deepEqual([fresh.start, fresh.end, fresh.replace, fresh.note], [70, 80, [], null]);
});

test("notes join once each, within the limit", () => {
  assert.equal(joinNotes([" a ", null, "a", "", "b"]), "a\n\nb");
  assert.equal(joinNotes([null, "  "]), null);
  assert.equal(joinNotes(["x".repeat(1500), "y".repeat(1500)])?.length, 2000);
});

test("a selection too long to keep is refused with a reason", () => {
  assert.equal(highlightProblem(0, 10, "ten words"), null);
  assert.match(highlightProblem(0, 7000, "long") ?? "", /كبير/);
  assert.match(highlightProblem(5, 5, "") ?? "", /حدّد/);
});

test("a saved highlight is found again: in place, or its words nearest to where it was", () => {
  const layer = "Be sober. Look also at these. Be sober in thy relaxation.";
  const first = layer.indexOf("Be sober");
  const second = layer.lastIndexOf("Be sober");
  assert.deepEqual(placeOnPage(layer, { start: second, end: second + 8, quote: "Be sober" }), {
    start: second,
    end: second + 8,
  });
  // The page's text moved by a few letters: the nearest copy of the words wins.
  const moved = "  " + layer;
  assert.deepEqual(placeOnPage(moved, { start: second, end: second + 8, quote: "Be sober" }), {
    start: second + 2,
    end: second + 10,
  });
  assert.deepEqual(placeOnPage(moved, { start: first, end: first + 8, quote: "Be sober" }), {
    start: first + 2,
    end: first + 10,
  });
  // Spaces and line breaks do not count.
  assert.deepEqual(placeOnPage("Lookalso at", { start: 0, end: 8, quote: "Look also" }), {
    start: 0,
    end: 8,
  });
  assert.equal(placeOnPage(layer, { start: 0, end: 5, quote: "Not here" }), null);
});

test("«دفتري» lists a book's highlights by page, then by place", () => {
  const list = [h("c", 9, 0, 5), h("b", 2, 40, 50), h("a", 2, 10, 20)];
  assert.deepEqual(
    inBookOrder(list).map((x) => x.id),
    ["a", "b", "c"],
  );
});

test("the database's refusals in the reader's words", () => {
  assert.match(highlightErrorText("book_highlights_full"), /2000/);
  assert.match(highlightErrorText("network"), /جرّب/);
});
