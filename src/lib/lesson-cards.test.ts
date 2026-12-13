import assert from "node:assert/strict";
import test from "node:test";

// A stand-in for the browser's storage, so the real save and read-back run as on the page.
const store = new Map<string, string>();
(globalThis as { window?: unknown }).window = {
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, String(value)),
    removeItem: (key: string) => void store.delete(key),
  },
  addEventListener() {},
  dispatchEvent() {
    return true;
  },
};

const lessonCards = await import("./lesson-cards.ts");
const { readCards } = await import("./use-flashcards.ts");
const { setLanguageScope } = await import("./language-scope.ts");
const {
  lessonCardFaces,
  mergeLessonCards,
  saveLessonCards,
  suggestedPlace,
  lastLessonSubject,
  rememberLessonSubject,
  DEFAULT_LESSON_SUBJECT,
} = lessonCards;

const word = (w: string, meaning: string, article: "der" | "die" | "das" | null = null) => ({
  id: w,
  word: w,
  article,
  plural: "",
  meaning,
  example: `${w}!`,
  example_ar: `${meaning}!`,
  emoji: "",
  audio: "",
  audio_slow: "",
  example_audio: "",
  example_audio_slow: "",
});
const words = [
  word("Guten Morgen", "صباح الخير"),
  word("Tschüss", "باي"),
  word("Name", "اسم", "der"),
];
const pool = [
  { text: "Guten Morgen!", meaning: "صباح الخير!", focus: "", audio: "", audio_slow: "", word: 0 },
  { text: "Wie geht's?", meaning: "كيفك؟", focus: "", audio: "", audio_slow: "", sentence: 0 },
];

test("every word of the lesson and its own sentences become cards", () => {
  const faces = lessonCardFaces(words, pool);
  assert.deepEqual(
    faces.map((face) => face.front),
    ["Guten Morgen", "Tschüss", "der Name", "Wie geht's?"],
  );
  assert.match(faces[0]!.back, /^صباح الخير\n\nGuten Morgen!\nصباح الخير!$/);
});

test("the subject chosen last time is suggested again, with the lesson as its sub-subject", () => {
  assert.deepEqual(suggestedPlace(null, "التحية والوداع"), {
    subject: DEFAULT_LESSON_SUBJECT,
    sub: "التحية والوداع",
  });
  assert.deepEqual(suggestedPlace("ألماني A1", "التحية والوداع"), {
    subject: "ألماني A1",
    sub: "التحية والوداع",
  });
});

test("cards already there are not added twice, and the limit holds", () => {
  let n = 0;
  const id = () => `c${n++}`;
  const first = mergeLessonCards([], lessonCardFaces(words, pool), id, 3);
  assert.equal(first.added, 3);
  assert.equal(first.full, true);
  const again = mergeLessonCards(first.cards, [{ front: "  guten morgen ", back: "x" }], id);
  assert.equal(again.added, 0);
  assert.equal(again.already, 1);
});

test("a save really lands where the flashcards page reads, in the learner's language", () => {
  setLanguageScope({ active: "de", legacy: null });
  const place = { subject: "ألماني A1", sub: "التحية والوداع" };
  const faces = lessonCardFaces(words, pool);
  const saved = saveLessonCards(place, faces);
  assert.deepEqual(saved, { ok: true, added: 4, already: 0, full: false });
  const cards = readCards(place.subject, place.sub);
  assert.deepEqual(
    cards.map((card) => card.front),
    faces.map((face) => face.front),
  );
  assert.ok(cards.every((card) => card.id && card.back));
  // Saved under the German space's own key, not another language's.
  assert.ok([...store.keys()].some((key) => key.includes("@de_") && key.includes("fc_")));
  // A second save adds nothing and still counts as saved.
  assert.deepEqual(saveLessonCards(place, faces), { ok: true, added: 0, already: 4, full: false });
  assert.equal(readCards(place.subject, place.sub).length, 4);
  rememberLessonSubject(place.subject);
  assert.equal(lastLessonSubject(), "ألماني A1");
});
