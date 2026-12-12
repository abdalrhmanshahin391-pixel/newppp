import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_STOP_WORDS,
  WORD_EXERCISES,
  blankSentence,
  buildWordSteps,
  cleanStopWord,
  cleanStopWords,
  letterTiles,
  matchGroups,
  missingAudio,
  sameWord,
  spokenWord,
  stepWords,
  unusedAudio,
  wordAudioPath,
  wordExerciseList,
  wordOptions,
  wordRoundResult,
  wordStageOf,
  type StopWord,
} from "./path-words.ts";

/** A repeatable random for the tests. */
function seeded(seed = 7) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

const ITEM = "0b6c1f7e-6f0a-4c39-9a64-5f3f3c1e2a10";

function words(): StopWord[] {
  return cleanStopWords(
    [
      {
        word: "Hund",
        article: "der",
        plural: "Hunde",
        meaning: "كلب",
        example: "Der Hund schläft.",
        example_ar: "الكلب نايم.",
        emoji: "🐶",
      },
      { word: "die Katze", meaning: "قطة", example: "Die Katze trinkt Milch.", emoji: "🐱" },
      { word: "Haus", article: "das", meaning: "بيت", example: "Das Haus ist groß." },
      { word: "Buch", article: "das", meaning: "كتاب", example: "Ich lese ein Buch." },
      { word: "laufen", meaning: "يركض", example: "Wir laufen schnell." },
      { word: "Apfel", article: "der", meaning: "تفاحة", example: "Der Apfel ist rot." },
    ],
    "de",
  );
}

test("a word is cleaned: article moved out of the word, limits, only a real emoji", () => {
  const cat = cleanStopWord({ word: "  die   Katze ", meaning: " قطة ", emoji: "cat" }, "de");
  assert.ok(cat);
  assert.equal(cat.word, "Katze");
  assert.equal(cat.article, "die");
  assert.equal(cat.emoji, "");
  assert.equal(cat.meaning, "قطة");
  // English keeps no article or plural.
  const apple = cleanStopWord(
    { word: "apple", article: "der", plural: "apples", meaning: "تفاحة", emoji: "🍎" },
    "en",
  );
  assert.equal(apple?.article, null);
  assert.equal(apple?.plural, "");
  assert.equal(apple?.emoji, "🍎");
  // A word or a meaning missing: not a word.
  assert.equal(cleanStopWord({ word: "Hund" }, "de"), null);
  assert.equal(cleanStopWord({ meaning: "كلب" }, "de"), null);
  assert.equal(cleanStopWord("Hund", "de"), null);
  // A voice path from elsewhere is dropped.
  const odd = cleanStopWord({ word: "Hund", meaning: "كلب", audio: "../secret.mp3" }, "de");
  assert.equal(odd?.audio, "");
  // An unknown article is ignored.
  assert.equal(cleanStopWord({ word: "Hund", article: "le", meaning: "كلب" }, "de")?.article, null);
});

test("a list keeps one entry per word, fresh ids, and at most the limit", () => {
  const list = cleanStopWords(
    [
      { id: "same-id", word: "Hund", article: "der", meaning: "كلب" },
      { id: "same-id", word: "der hund", meaning: "كلب" },
      { id: "same-id", word: "Katze", article: "die", meaning: "قطة" },
    ],
    "de",
  );
  assert.equal(list.length, 2);
  assert.notEqual(list[0].id, list[1].id);
  const many = Array.from({ length: 40 }, (_, i) => ({ word: `Wort${i}`, meaning: `كلمة ${i}` }));
  assert.equal(cleanStopWords(many, "de").length, MAX_STOP_WORDS);
  assert.deepEqual(cleanStopWords("nope", "de"), []);
});

test("the voice says a noun with its article; files follow what is said", () => {
  const [dog] = words();
  assert.equal(spokenWord(dog), "der Hund");
  const path = wordAudioPath(ITEM, dog, "audio", "de");
  assert.match(path, new RegExp(`^words/${ITEM}/[a-z0-9-]+-w-[a-z0-9]+\\.mp3$`));
  // The same word, the same file; a changed word, a new one.
  assert.equal(wordAudioPath(ITEM, { ...dog }, "audio", "de"), path);
  assert.notEqual(wordAudioPath(ITEM, { ...dog, word: "Hunde" }, "audio", "de"), path);
  assert.notEqual(wordAudioPath(ITEM, dog, "audio_slow", "de"), path);
  // Every file a cleaned word may keep passes the cleaner.
  for (const field of ["audio", "audio_slow", "example_audio"] as const) {
    const kept = cleanStopWord({ ...dog, [field]: wordAudioPath(ITEM, dog, field, "de") }, "de");
    assert.equal(kept?.[field], wordAudioPath(ITEM, dog, field, "de"));
  }
});

test("only missing or outdated voice files are made; unused ones are found", () => {
  const list = words();
  const jobs = missingAudio(ITEM, list, "de");
  // Three files per word with an example (all six have one).
  assert.equal(jobs.length, list.length * 3);
  const done = list.map((word) => ({
    ...word,
    audio: wordAudioPath(ITEM, word, "audio", "de"),
    audio_slow: wordAudioPath(ITEM, word, "audio_slow", "de"),
    example_audio: wordAudioPath(ITEM, word, "example_audio", "de"),
  }));
  assert.equal(missingAudio(ITEM, done, "de").length, 0);
  done[0] = { ...done[0], example: "Der Hund bellt." };
  assert.deepEqual(
    missingAudio(ITEM, done, "de").map((job) => [job.index, job.field]),
    [[0, "example_audio"]],
  );
  const files = [done[1].audio, `words/${ITEM}/old-w-1.mp3`];
  assert.deepEqual(unusedAudio(files, done), [`words/${ITEM}/old-w-1.mp3`]);
});

test("the exercises saved: empty means all", () => {
  assert.deepEqual(wordExerciseList(null), WORD_EXERCISES);
  assert.deepEqual(wordExerciseList([]), WORD_EXERCISES);
  assert.deepEqual(wordExerciseList(["speak", "meaning", "nope"]), ["meaning", "speak"]);
});

test("choices hold the right word once, and never two words with one meaning", () => {
  const list = [
    ...words(),
    ...cleanStopWords([{ word: "Köter", article: "der", meaning: "كلب" }], "de"),
  ];
  const random = seeded(3);
  for (let round = 0; round < 50; round++) {
    const right = round % list.length;
    const options = wordOptions(list, right, random);
    assert.equal(options.length, 4);
    assert.equal(options.filter((i) => i === right).length, 1);
    const meanings = options.map((i) => list[i].meaning);
    assert.equal(new Set(meanings).size, meanings.length);
  }
  // Two words: two choices.
  assert.equal(wordOptions(list.slice(0, 2), 0, random).length, 2);
});

test("letter tiles are the word's letters, never in the right order", () => {
  const random = seeded(11);
  for (const word of ["Hund", "Katze", "laufen", "Apfel"]) {
    for (let i = 0; i < 30; i++) {
      const tiles = letterTiles(word, random);
      assert.ok(tiles);
      assert.notEqual(tiles.join(""), word.toLowerCase());
      assert.deepEqual([...tiles].sort(), [...word.toLowerCase()].sort());
    }
  }
  assert.equal(letterTiles("ab"), null);
  assert.equal(letterTiles("to run"), null);
  assert.equal(letterTiles("Donaudampfschiff"), null);
  assert.equal(letterTiles("aaa"), null);
});

test("a gap only when the sentence holds the word as written", () => {
  const [dog, , , book, run] = words();
  assert.deepEqual(blankSentence(dog), { before: "Der ", after: " schläft." });
  assert.deepEqual(blankSentence(book), { before: "Ich lese ein ", after: "." });
  assert.deepEqual(blankSentence(run), { before: "Wir ", after: " schnell." });
  // Part of a longer word does not count.
  assert.equal(blankSentence({ ...dog, example: "Die Hundehütte ist alt." }), null);
  assert.equal(blankSentence({ ...dog, example: "" }), null);
  // Letters outside English count as letters.
  assert.equal(blankSentence({ ...dog, word: "groß", example: "Er ist großartig." }), null);
});

test("match groups hold three to five words", () => {
  assert.deepEqual(matchGroups([1, 2]), []);
  for (let n = 3; n <= 20; n++) {
    const groups = matchGroups(Array.from({ length: n }, (_, i) => i));
    assert.equal(groups.flat().length, n);
    for (const group of groups) assert.ok(group.length >= 3 && group.length <= 5, `${n}`);
  }
});

test("a round meets every word, asks one understand question each, then practises", () => {
  const list = words();
  const steps = buildWordSteps(list, WORD_EXERCISES, { random: seeded(5) });
  const learn = steps.filter((step) => step.type === "learn");
  assert.equal(learn.length, list.length);
  const understand = steps.filter((step) => wordStageOf(step) === "understand");
  assert.equal(understand.length, list.length);
  assert.deepEqual(
    understand.map((step) => stepWords(step)[0]).sort(),
    list.map((_, i) => i),
  );
  // The three understand kinds take turns.
  assert.deepEqual([...new Set(understand.map((step) => step.type))].sort(), [
    "listen",
    "meaning",
    "reverse",
  ]);
  // Stages never go back.
  const order = { learn: 0, understand: 1, practise: 2 };
  for (let i = 1; i < steps.length; i++)
    assert.ok(order[wordStageOf(steps[i])] >= order[wordStageOf(steps[i - 1])]);
  const kinds = new Set(steps.map((step) => step.type));
  for (const kind of ["match", "letters", "blank", "speak"])
    assert.ok(kinds.has(kind as never), kind);
  assert.ok(steps.filter((step) => step.type === "speak").length <= 3);
});

test("a round follows the exercises chosen, and repeating mistakes keeps to those words", () => {
  const list = words();
  const onlyMeaning = buildWordSteps(list, ["meaning"], { random: seeded(2) });
  assert.ok(onlyMeaning.every((step) => step.type === "learn" || step.type === "meaning"));
  const retry = buildWordSteps(list, WORD_EXERCISES, { only: [1, 4], random: seeded(9) });
  for (const step of retry) {
    if (step.type === "match") assert.equal(step.words.length, 3);
    else assert.ok([1, 4].includes(step.word));
  }
  // Retry still finds wrong choices among all the words.
  const ask = retry.find((step) => step.type === "meaning" || step.type === "reverse");
  assert.ok(ask && "options" in ask && ask.options.length === 4);
  assert.deepEqual(buildWordSteps([], WORD_EXERCISES), []);
});

test("the result counts graded steps and names the words to review", () => {
  const list = words();
  const steps = buildWordSteps(list, ["meaning", "match", "speak"], { random: seeded(4) });
  const results: Record<number, { right: boolean; missed?: number[] }> = {};
  let firstWrong = -1;
  steps.forEach((step, index) => {
    if (step.type === "meaning") {
      const wrong = firstWrong === -1;
      if (wrong) firstWrong = step.word;
      results[index] = { right: !wrong };
    }
    if (step.type === "match") results[index] = { right: false, missed: [step.words[0]] };
  });
  const summary = wordRoundResult(steps, results);
  const matches = steps.filter((step) => step.type === "match");
  assert.equal(summary.graded, list.length + matches.length);
  assert.equal(summary.right, list.length - 1);
  const review = new Set([
    firstWrong,
    ...matches.map((step) => (step as { words: number[] }).words[0]),
  ]);
  assert.deepEqual(
    summary.review,
    [...review].sort((a, b) => a - b),
  );
  assert.equal(summary.learnt.length + summary.review.length, list.length);
});

test("answers compare without case, spacing or ß/ss", () => {
  assert.ok(sameWord(" hund ", "Hund"));
  assert.ok(sameWord("strasse", "Straße"));
  assert.ok(!sameWord("schon", "schön"));
});
