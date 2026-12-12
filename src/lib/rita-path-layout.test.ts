import assert from "node:assert/strict";
import test from "node:test";
import {
  exerciseCount,
  exerciseMode,
  pathItemTitle,
  insertRef,
  layoutOrders,
  mergePath,
  swapRefs,
  type PathItem,
  type PathRef,
} from "./rita-path-layout.ts";

const L = (id: string): PathRef => ({ type: "lesson", id });
const I = (id: string): PathRef => ({ type: "item", id });
const item = (id: string, path_order: number): PathItem => ({
  id,
  kind: "exercises",
  title: id,
  path_order,
  resource_count: 0,
});

test("merge puts items between lessons by order, unordered lessons last", () => {
  const merged = mergePath(
    [
      { id: "a", path_order: 1 },
      { id: "x", path_order: null },
      { id: "b", path_order: 2 },
    ],
    [item("i", 1.5), item("j", 0.5)],
  );
  assert.deepEqual(
    merged.map((node) => (node.type === "lesson" ? node.lesson.id : node.item.id)),
    ["j", "a", "i", "b", "x"],
  );
});

test("swap and insert", () => {
  const list = [L("a"), I("i"), L("b")];
  assert.deepEqual(swapRefs(list, "a", "b"), [L("b"), I("i"), L("a")]);
  assert.deepEqual(swapRefs(list, "a", "missing"), list);
  assert.deepEqual(insertRef(list, 1, I("n")), [L("a"), I("n"), I("i"), L("b")]);
  assert.deepEqual(insertRef(list, 99, I("n")), [L("a"), I("i"), L("b"), I("n")]);
});

test("lessons keep their slots; items sit between them", () => {
  const out = layoutOrders([L("b"), I("i"), I("j"), L("a"), I("k")], { a: 3, b: 7 });
  assert.deepEqual(out.lessons, [
    { id: "b", path_order: 3 },
    { id: "a", path_order: 7 },
  ]);
  const at = Object.fromEntries(out.items.map((entry) => [entry.id, entry.path_order]));
  assert.ok(at.i > 3 && at.i < at.j && at.j < 7);
  assert.ok(at.k > 7 && at.k < 8);
});

test("items before the first lesson and with no lessons at all", () => {
  const first = layoutOrders([I("i"), L("a")], { a: 5 });
  assert.ok(first.items[0].path_order > 4 && first.items[0].path_order < 5);
  const none = layoutOrders([I("i"), I("j")], {});
  assert.ok(none.items[0].path_order < none.items[1].path_order);
});

test("merging the saved layout gives the same order back", () => {
  const list = [I("x"), L("b"), I("i"), L("a"), I("k"), I("m")];
  const out = layoutOrders(list, { a: 2, b: 9 });
  const merged = mergePath(
    out.lessons.map((lesson) => ({ id: lesson.id, path_order: lesson.path_order })),
    out.items.map((entry) => item(entry.id, entry.path_order)),
  );
  assert.deepEqual(
    merged.map((node) => (node.type === "lesson" ? node.lesson.id : node.item.id)),
    list.map((ref) => ref.id),
  );
});

test("blank legacy exercise stops and mixed-media stops have the right map labels", () => {
  const empty = { ...item("A", 1), title: "تدريب بمقاطع الأفلام" };
  assert.equal(exerciseCount(empty), 0);
  assert.equal(pathItemTitle(empty), "تمارين");
  const custom = { ...empty, title: "محادثة في السوق" };
  assert.equal(pathItemTitle(custom), custom.title);
  const mixed = { ...empty, quiz_count: 3, gif_lines: [5, 8], film_lines: [5] };
  assert.equal(exerciseCount(mixed), 5);
  assert.equal(pathItemTitle(mixed), mixed.title);
  assert.equal(exerciseCount(empty), 0);
});

test("an exercises stop is a quiz stop or a clips stop", () => {
  const empty = { ...item("A", 1), title: "أسئلة" };
  assert.equal(exerciseMode(empty), null);
  assert.equal(exerciseMode({ ...empty, exercise_mode: "quiz" as const }), "quiz");
  assert.equal(exerciseMode({ ...empty, quiz_count: 4 }), "quiz");
  assert.equal(exerciseMode({ ...empty, clip_ids: ["c1"] }), "clips");
  assert.equal(exerciseMode({ ...empty, gif_lines: [2] }), "clips");
  assert.equal(exerciseMode({ ...empty, quiz_count: 2, clip_ids: ["c1"] }), null);
  assert.equal(exerciseMode({ ...empty, kind: "resources" as const }), null);
});

test("a words stop keeps its kind and counts its words", () => {
  const words = {
    ...item("A", 1),
    title: "كلمات",
    exercise_mode: "words" as const,
    word_count: 12,
  };
  assert.equal(exerciseMode(words), "words");
  assert.equal(exerciseCount(words), 12);
  assert.equal(exerciseMode({ ...words, word_count: 0 }), "words");
  // An unknown saved mode is ignored.
  assert.equal(exerciseMode({ ...words, exercise_mode: "games" as never, word_count: 0 }), null);
});
