import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_STOP_WORDS,
  WORD_EXERCISES,
  MAX_STOP_SENTENCES,
  blankSentence,
  buildWordSteps,
  cleanStopSentence,
  cleanStopSentences,
  cleanStopWord,
  cleanStopWords,
  gapChoices,
  sameSentence,
  sentenceAudioPath,
  sentenceOptions,
  sentencePool,
  sentenceTiles,
  stepSentences,
  letterTiles,
  matchGroups,
  missingAudio,
  roundHistory,
  roundStars,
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
  type WordStep,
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
  // Four files per word with an example (all six have one): the word and its example, each
  // at normal speed and slowly.
  assert.equal(jobs.length, list.length * 4);
  const done = list.map((word) => ({
    ...word,
    audio: wordAudioPath(ITEM, word, "audio", "de"),
    audio_slow: wordAudioPath(ITEM, word, "audio_slow", "de"),
    example_audio: wordAudioPath(ITEM, word, "example_audio", "de"),
    example_audio_slow: wordAudioPath(ITEM, word, "example_audio_slow", "de"),
  }));
  assert.equal(missingAudio(ITEM, done, "de").length, 0);
  done[0] = { ...done[0], example: "Der Hund bellt." };
  assert.deepEqual(
    missingAudio(ITEM, done, "de").map((job) => [job.index, job.field]),
    [
      [0, "example_audio"],
      [0, "example_audio_slow"],
    ],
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
  const understand = steps.filter((step) => ["meaning", "listen", "reverse"].includes(step.type));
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
  const retry = buildWordSteps(list, WORD_EXERCISES, {
    only: { words: [1, 4], sentences: [] },
    random: seeded(9),
  });
  for (const step of retry) {
    if (step.type === "match") assert.equal(step.words.length, 3);
    else if ("word" in step) assert.ok([1, 4].includes(step.word));
    else assert.fail(`a sentence step in a words-only retry: ${step.type}`);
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

const SENTENCES = cleanStopSentences([
  { text: "Wie heißt du?", meaning: "شو اسمك؟", focus: "heißt" },
  { text: "Ich wohne in Berlin.", meaning: "أنا ساكن ببرلين.", focus: "wohne" },
  { text: "Das ist mein Hund.", meaning: "هاد كلبي.", focus: "Katze" },
  { text: "wie  heißt du?", meaning: "مكرّرة" },
  { text: "Ohne Bedeutung." },
]);

test("sentences are cleaned: each once, a focus only when it is in the sentence", () => {
  assert.equal(SENTENCES.length, 3);
  assert.equal(SENTENCES[0].focus, "heißt");
  assert.equal(SENTENCES[2].focus, "");
  assert.equal(cleanStopSentence({ text: "Hallo!" }), null);
  const many = Array.from({ length: 30 }, (_, i) => ({ text: `Satz ${i}`, meaning: `جملة ${i}` }));
  assert.equal(cleanStopSentences(many).length, MAX_STOP_SENTENCES);
});

test("the sentence pool holds the stop's sentences, then the examples, each once", () => {
  const list = words();
  const pool = sentencePool(list, SENTENCES);
  assert.deepEqual(
    pool.slice(0, 3).map((item) => item.sentence),
    [0, 1, 2],
  );
  // Examples need a translation: «die Katze» has one, a word without example_ar does not count.
  const examples = pool.filter((item) => item.word !== undefined);
  assert.ok(examples.every((item) => list[item.word!].example_ar));
  assert.equal(new Set(pool.map((item) => item.text.toLowerCase())).size, pool.length);
  // An example's focus is its word when the example holds it.
  const dog = pool.find((item) => item.word === 0)!;
  assert.equal(dog.focus, "Hund");
});

test("sentence choices, tiles, gaps and the built sentence", () => {
  const list = words();
  const pool = sentencePool(list, SENTENCES);
  const random = seeded(13);
  for (let right = 0; right < pool.length; right++) {
    const options = sentenceOptions(pool, right, random);
    assert.equal(options.filter((i) => i === right).length, 1);
    assert.equal(new Set(options.map((i) => pool[i].meaning)).size, options.length);
  }
  for (let i = 0; i < 20; i++) {
    const tiles = sentenceTiles("Ich wohne in Berlin.", random);
    assert.ok(tiles);
    assert.notEqual(tiles.join(" "), "Ich wohne in Berlin.");
    assert.deepEqual([...tiles].sort(), ["Berlin.", "Ich", "in", "wohne"]);
  }
  assert.equal(sentenceTiles("Hallo du"), null);
  assert.ok(sameSentence(["Ich", "wohne", "in", "Berlin."], " Ich  wohne in Berlin. "));
  assert.ok(!sameSentence(["wohne", "Ich", "in", "Berlin."], "Ich wohne in Berlin."));
  const choices = gapChoices(pool, list, 1, random);
  assert.ok(choices.includes("wohne"));
  assert.equal(new Set(choices.map((c) => c.toLowerCase())).size, choices.length);
  assert.ok(choices.every((c) => !/\s/.test(c)));
});

test("a round with sentences meets them, asks their meaning, orders them and fills their gaps", () => {
  const list = words();
  const steps = buildWordSteps(list, WORD_EXERCISES, { sentences: SENTENCES, random: seeded(21) });
  const met = steps.filter((step) => step.type === "learn_sentence");
  assert.equal(met.length, SENTENCES.length);
  const kinds = steps.map((step) => step.type);
  for (const kind of ["sentence_meaning", "sentence_order", "sentence_gap"])
    assert.ok(kinds.includes(kind as never), kind);
  // Own sentences come first for meaning and order.
  const firstMeaning = steps.find((step) => step.type === "sentence_meaning");
  const pool = sentencePool(list, SENTENCES);
  assert.ok(
    firstMeaning && pool[(firstMeaning as { sentence: number }).sentence].sentence !== undefined,
  );
  // A gap only in an own sentence with a focus word, and the focus is a choice.
  for (const step of steps)
    if (step.type === "sentence_gap") {
      const item = pool[step.sentence];
      assert.ok(item.sentence !== undefined && item.focus);
      assert.ok(step.options.includes(item.focus));
      assert.equal(step.before + item.focus + step.after, item.text);
    }
  // Stages still never go back.
  const order = { learn: 0, understand: 1, practise: 2 };
  for (let i = 1; i < steps.length; i++)
    assert.ok(order[wordStageOf(steps[i])] >= order[wordStageOf(steps[i - 1])], steps[i].type);
  // Without the sentence exercises: no sentence questions (the sentences are still met).
  const plain = buildWordSteps(list, ["meaning"], { sentences: SENTENCES, random: seeded(2) });
  assert.ok(plain.every((step) => ["learn", "learn_sentence", "meaning"].includes(step.type)));
});

test("missed sentences are reviewed and retried on their own", () => {
  const list = words();
  const steps = buildWordSteps(list, ["sentence_meaning", "sentence_order"], {
    sentences: SENTENCES,
    random: seeded(8),
  });
  const results: Record<number, { right: boolean }> = {};
  let missed = -1;
  steps.forEach((step, index) => {
    if (step.type === "sentence_meaning" || step.type === "sentence_order") {
      const wrong = missed === -1;
      if (wrong) missed = step.sentence;
      results[index] = { right: !wrong };
    }
  });
  const summary = wordRoundResult(steps, results);
  assert.deepEqual(summary.reviewSentences, [missed]);
  assert.deepEqual(summary.review, []);
  const retry = buildWordSteps(list, ["sentence_meaning", "sentence_order"], {
    sentences: SENTENCES,
    only: { words: summary.review, sentences: summary.reviewSentences },
    random: seeded(3),
  });
  assert.ok(retry.length > 0);
  for (const step of retry) assert.deepEqual(stepSentences(step), [missed]);
});

test("sentence voices are made and kept like the words' voices", () => {
  const list = words().map((word) => ({ ...word, example: "", example_ar: "" }));
  const jobs = missingAudio(ITEM, list, "de", SENTENCES);
  const sentenceJobs = jobs.filter((job) => job.kind === "sentence");
  assert.equal(sentenceJobs.length, SENTENCES.length * 2);
  const path = sentenceAudioPath(ITEM, SENTENCES[0], "audio", "de");
  assert.match(path, new RegExp(`^words/${ITEM}/[a-z0-9-]+-t-[a-z0-9]+\\.mp3$`));
  assert.equal(cleanStopSentence({ ...SENTENCES[0], audio: path })?.audio, path);
  const kept = [{ ...SENTENCES[0], audio: path }];
  assert.deepEqual(unusedAudio([path, `words/${ITEM}/gone-t-1.mp3`], [], kept), [
    `words/${ITEM}/gone-t-1.mp3`,
  ]);
});

test("the round's history follows each word and sentence; stars follow the share", () => {
  const steps: WordStep[] = [
    { type: "learn", word: 0 },
    { type: "meaning", word: 0, options: [0, 1] },
    { type: "match", words: [0, 1, 2] },
    { type: "sentence_meaning", sentence: 0, options: [0, 1] },
    { type: "speak", word: 1 },
  ];
  const history = roundHistory(steps, {
    1: { right: true },
    2: { right: false, missed: [1] },
    3: { right: false },
    4: { right: true },
  });
  assert.deepEqual(history.words.get(0), [true, true]);
  assert.deepEqual(history.words.get(1), [false]);
  assert.deepEqual(history.words.get(2), [true]);
  assert.deepEqual(history.sentences.get(0), [false]);
  assert.equal(roundStars(0, 0), 3);
  assert.equal(roundStars(9, 10), 3);
  assert.equal(roundStars(7, 10), 2);
  assert.equal(roundStars(3, 10), 1);
});
