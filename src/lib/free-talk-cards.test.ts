import assert from "node:assert/strict";
import test from "node:test";
import {
  cardsCountText,
  coachCards,
  readLastPlace,
  readPlace,
  writePlace,
} from "./free-talk-cards.ts";

const answer = (
  version: string,
  note = "",
  corrected: string | null = null,
  why: string | null = null,
) => ({
  version,
  note,
  corrected,
  why,
});

test("a right sentence saves each way that was opened, front in the language learned", () => {
  const cards = coachCards({
    sentence: "Uh, yes, of course.",
    say: false,
    answers: {
      casual: answer("yeah, of course", "agreeing politely"),
      professional: answer("Yes, certainly.", "at work"),
    },
  });
  assert.deepEqual(cards, [
    { front: "yeah, of course", back: "عادي · agreeing politely" },
    { front: "Yes, certainly.", back: "رسمي · at work" },
  ]);
});

test("a sentence with a mistake saves its correction first, with why", () => {
  const cards = coachCards({
    sentence: "I go yesterday",
    say: false,
    answers: { casual: answer("I went yesterday.", "everyday", "I went yesterday.", "past tense") },
  });
  assert.equal(cards.length, 1, "the casual way that equals the correction is one card");
  assert.deepEqual(cards[0], {
    front: "I went yesterday.",
    back: "الصح بدل: I go yesterday\npast tense",
  });
});

test("an Arabic line keeps Arabic on the back only", () => {
  const cards = coachCards({
    sentence: "بدي قهوة",
    say: true,
    answers: { casual: answer("I'd like a coffee.", "ordering") },
  });
  assert.deepEqual(cards, [
    { front: "I'd like a coffee.", back: "عادي · بدل: بدي قهوة · ordering" },
  ]);
});

test("nothing opened, nothing to save", () => {
  assert.deepEqual(coachCards({ sentence: "Hi", say: false, answers: {} }), []);
});

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

test("the place is kept per conversation and offered again for the next one", () => {
  const store = memory();
  assert.equal(readPlace(store, "u1", "c1"), null);
  writePlace(store, "u1", "en", null, { subject: "English ", sub: " Daily" });
  assert.equal(readPlace(store, "u1", "c1"), null, "a conversation not made yet keeps nothing");
  assert.deepEqual(readLastPlace(store, "u1", "en"), { subject: "English", sub: "Daily" });
  writePlace(store, "u1", "en", "c1", { subject: "English", sub: "Café" });
  assert.deepEqual(readPlace(store, "u1", "c1"), { subject: "English", sub: "Café" });
  assert.equal(readLastPlace(store, "u1", "de"), null, "another language starts empty");
  assert.equal(readPlace(store, "u2", "c1"), null, "another account sees nothing");
});

test("a broken value reads as no place", () => {
  const store = memory();
  store.setItem("uzywa-ft-place:u1:c1", "{oops");
  assert.equal(readPlace(store, "u1", "c1"), null);
  store.setItem("uzywa-ft-place:u1:c2", JSON.stringify({ subject: "A", sub: "" }));
  assert.equal(readPlace(store, "u1", "c2"), null);
});

test("counts in spoken Arabic", () => {
  assert.equal(cardsCountText(1), "بطاقة وحدة");
  assert.equal(cardsCountText(2), "بطاقتين");
  assert.match(cardsCountText(3), /بطاقات$/);
});
