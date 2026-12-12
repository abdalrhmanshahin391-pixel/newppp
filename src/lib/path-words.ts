// A «كلمات» (words) stop on the lesson path: the words an admin keeps in it, cleaning what an
// admin typed or the AI drafted, where each word's recorded voice lives, and the learner page's
// rounds (meet the words → understand them → practise them). Pure: no React, no database.

export const WORDS_AUDIO_BUCKET = "rita-word-audio";
export const MAX_STOP_WORDS = 20;
export const MIN_STOP_WORDS = 3;

export type Article = "der" | "die" | "das";
export const ARTICLES: Article[] = ["der", "die", "das"];

export type StopWord = {
  id: string;
  /** The word without its article ("Hund", "apple", "to run"). */
  word: string;
  /** A German noun's article; null for anything else. */
  article: Article | null;
  /** A German noun's plural ("Hunde"), or "". */
  plural: string;
  /** The Arabic meaning, a few words. */
  meaning: string;
  /** One short sentence using the word exactly as written. */
  example: string;
  example_ar: string;
  /** One emoji that pictures the word, or "". */
  emoji: string;
  /** Paths in the public word-audio bucket ("" before the voice is made). */
  audio: string;
  audio_slow: string;
  example_audio: string;
};

export type AudioField = "audio" | "audio_slow" | "example_audio";

export type WordExercise =
  | "meaning"
  | "listen"
  | "reverse"
  | "match"
  | "letters"
  | "blank"
  | "speak";

export const WORD_EXERCISES: WordExercise[] = [
  "meaning",
  "listen",
  "reverse",
  "match",
  "letters",
  "blank",
  "speak",
];

export const WORD_EXERCISE_LABEL: Record<WordExercise, { ar: string; en: string; hint: string }> = {
  meaning: { ar: "شو معناها؟", en: "What does it mean?", hint: "بيشوف الكلمة وبيختار معناها" },
  listen: { ar: "اسمع واختار", en: "Listen and choose", hint: "بيسمع الكلمة وبيختار كيف بتنكتب" },
  reverse: {
    ar: "أي كلمة معناها…؟",
    en: "Which word means…?",
    hint: "بيشوف المعنى بالعربي وبيختار الكلمة",
  },
  match: { ar: "وصّل", en: "Match", hint: "بيوصّل كل كلمة بمعناها" },
  letters: { ar: "رتّب الحروف", en: "Build the word", hint: "بيركّب الكلمة من حروفها" },
  blank: { ar: "كمّل الجملة", en: "Fill the gap", hint: "بيختار الكلمة الناقصة من الجملة" },
  speak: { ar: "قولها", en: "Say it", hint: "بيسمع، بيسجّل صوته، وبيقارن" },
};

/** Understand-stage exercises (one question per word) and practise-stage ones. */
const UNDERSTAND: WordExercise[] = ["meaning", "listen", "reverse"];

/** The exercises a stop uses. Empty or missing: all of them. */
export function wordExerciseList(saved: readonly string[] | null | undefined): WordExercise[] {
  const picked = WORD_EXERCISES.filter((exercise) => saved?.includes(exercise));
  return picked.length ? picked : [...WORD_EXERCISES];
}

const AUDIO_PATH = /^words\/[0-9a-f-]{36}\/[a-z0-9-]{1,60}\.mp3$/;
const WORD_ID = /^[a-z0-9-]{4,40}$/;
const PICTURE = /\p{Extended_Pictographic}/u;

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `w-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * One word from an admin's form or the AI, tidied: limits, an article only for German, an article
 * typed into the word moved to its field, only a real emoji. Null when the word or meaning is missing.
 */
export function cleanStopWord(raw: unknown, language: string): StopWord | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  let word = text(row.word, 60);
  let article: Article | null = null;
  if (language === "de") {
    const given = text(row.article, 3).toLowerCase();
    if (ARTICLES.includes(given as Article)) article = given as Article;
    const typed = /^(der|die|das)\s+(.+)$/i.exec(word);
    if (typed) {
      article ??= typed[1].toLowerCase() as Article;
      word = typed[2];
    }
  }
  const meaning = text(row.meaning, 80);
  if (!word || !meaning) return null;
  const emoji = text(row.emoji, 16);
  const audio = (field: AudioField) => {
    const value = text(row[field], 120);
    return AUDIO_PATH.test(value) ? value : "";
  };
  const id = text(row.id, 40);
  return {
    id: WORD_ID.test(id) ? id : newId(),
    word,
    article,
    plural: language === "de" ? text(row.plural, 60) : "",
    meaning,
    example: text(row.example, 200),
    example_ar: text(row.example_ar, 240),
    emoji: PICTURE.test(emoji) ? [...emoji].slice(0, 4).join("") : "",
    audio: audio("audio"),
    audio_slow: audio("audio_slow"),
    example_audio: audio("example_audio"),
  };
}

/** Comparable form of a word or meaning: case, spacing, edge punctuation and ß/ss ignored. */
export function wordKey(value: string): string {
  return value
    .normalize("NFC")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/^[\s"'“”„«»().,!?;:¿¡-]+|[\s"'“”„«»().,!?;:¿¡-]+$/g, "")
    .replace(/\s+/g, " ");
}

/** A list from the editor or the AI: cleaned, one entry per word, at most MAX_STOP_WORDS. */
export function cleanStopWords(list: unknown, language: string): StopWord[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const ids = new Set<string>();
  const words: StopWord[] = [];
  for (const raw of list) {
    const word = cleanStopWord(raw, language);
    if (!word) continue;
    const key = `${word.article ?? ""} ${wordKey(word.word)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (ids.has(word.id)) word.id = newId();
    ids.add(word.id);
    words.push(word);
    if (words.length === MAX_STOP_WORDS) break;
  }
  return words;
}

/** What the voice says for a word: a German noun with its article ("der Hund"). */
export function spokenWord(word: Pick<StopWord, "word" | "article">): string {
  return word.article ? `${word.article} ${word.word}` : word.word;
}

/** The text an audio field holds. */
export function audioText(word: StopWord, field: AudioField): string {
  return field === "example_audio" ? word.example : spokenWord(word);
}

/** Short, stable hash (FNV-1a) so a changed word gets a new file and an unchanged one keeps its own. */
export function textHash(value: string): string {
  let hash = 0x811c9dc5;
  for (const char of value) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

const FIELD_TAG: Record<AudioField, string> = {
  audio: "w",
  audio_slow: "s",
  example_audio: "e",
};

/** Where a word's voice is stored: `words/<stop>/<word>-<kind>-<hash of what is said>.mp3`. */
export function wordAudioPath(
  itemId: string,
  word: StopWord,
  field: AudioField,
  language: string,
): string {
  const said = audioText(word, field);
  return `words/${itemId}/${word.id}-${FIELD_TAG[field]}-${textHash(`${language}|${field}|${said}`)}.mp3`;
}

/** The voice files a stop still has to make (a field empty or made for older text). */
export function missingAudio(
  itemId: string,
  words: StopWord[],
  language: string,
): { index: number; field: AudioField; path: string; text: string }[] {
  const jobs: { index: number; field: AudioField; path: string; text: string }[] = [];
  words.forEach((word, index) => {
    for (const field of ["audio", "audio_slow", "example_audio"] as AudioField[]) {
      const said = audioText(word, field);
      if (!said) continue;
      const path = wordAudioPath(itemId, word, field, language);
      if (word[field] !== path) jobs.push({ index, field, path, text: said });
    }
  });
  return jobs;
}

/** The voice files no word uses any more (to remove after a save). */
export function unusedAudio(files: string[], words: StopWord[]): string[] {
  const used = new Set(words.flatMap((word) => [word.audio, word.audio_slow, word.example_audio]));
  return files.filter((file) => !used.has(file));
}

/** The voice can be made for these languages; others use the browser's voice. */
export function hasStudioVoice(language: string): language is "en" | "de" {
  return language === "en" || language === "de";
}

// ---------- the learner's rounds ----------

export type WordStep =
  | { type: "learn"; word: number }
  | { type: "meaning" | "listen" | "reverse"; word: number; options: number[] }
  | { type: "match"; words: number[] }
  | { type: "letters"; word: number; tiles: string[] }
  | { type: "blank"; word: number; options: number[]; before: string; after: string }
  | { type: "speak"; word: number };

export type WordStage = "learn" | "understand" | "practise";

export function wordStageOf(step: WordStep): WordStage {
  if (step.type === "learn") return "learn";
  return UNDERSTAND.includes(step.type as WordExercise) ? "understand" : "practise";
}

/** Steps that are marked right or wrong (meeting a word and saying it are not). */
export function isGraded(step: WordStep): boolean {
  return step.type !== "learn" && step.type !== "speak";
}

export function shuffle<T>(values: T[], random: () => number = Math.random): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Up to four choices (word indexes) with the right one among them. Choices never repeat a word
 * or a meaning, so two words that mean the same cannot both be offered.
 */
export function wordOptions(
  words: StopWord[],
  right: number,
  random: () => number = Math.random,
  size = 4,
): number[] {
  const seenWord = new Set([wordKey(words[right].word)]);
  const seenMeaning = new Set([wordKey(words[right].meaning)]);
  const others: number[] = [];
  for (const index of shuffle(
    words.map((_, i) => i),
    random,
  )) {
    if (index === right) continue;
    const w = wordKey(words[index].word);
    const m = wordKey(words[index].meaning);
    if (seenWord.has(w) || seenMeaning.has(m)) continue;
    seenWord.add(w);
    seenMeaning.add(m);
    others.push(index);
    if (others.length === size - 1) break;
  }
  return shuffle([right, ...others], random);
}

/** The letters of a word in a mixed order that is never the word itself. Null: not a fit. */
export function letterTiles(word: string, random: () => number = Math.random): string[] | null {
  const letters = [...word.toLocaleLowerCase()];
  if (letters.length < 3 || letters.length > 12 || /[\s\d]/.test(word)) return null;
  if (new Set(letters).size < 2) return null;
  for (let attempt = 0; attempt < 12; attempt++) {
    const mixed = shuffle(letters, random);
    if (mixed.join("") !== letters.join("")) return mixed;
  }
  return [...letters.slice(1), letters[0]];
}

/** The example with the word taken out, when it holds the word exactly as written. */
export function blankSentence(word: StopWord): { before: string; after: string } | null {
  const sentence = word.example;
  if (!sentence || !word.word) return null;
  const escaped = word.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(^|[^\\p{L}\\p{N}])(${escaped})(?=$|[^\\p{L}\\p{N}])`, "iu").exec(
    sentence,
  );
  if (!match) return null;
  const at = match.index + match[1].length;
  return { before: sentence.slice(0, at), after: sentence.slice(at + match[2].length) };
}

/** Words in groups of three to five for «وصّل». */
export function matchGroups(indexes: number[]): number[][] {
  if (indexes.length < 3) return [];
  const count = Math.ceil(indexes.length / 5);
  const groups: number[][] = [];
  let from = 0;
  for (let g = 0; g < count; g++) {
    const size = Math.ceil((indexes.length - from) / (count - g));
    groups.push(indexes.slice(from, from + size));
    from += size;
  }
  return groups;
}

const PRACTISE_LIMIT = { letters: 4, blank: 4, speak: 3 } as const;

/**
 * The learner's rounds: every word met on its own card, one understand question per word (the
 * kinds take turns), then practice. `only` limits the round to some words (repeating the mistakes);
 * the other words still serve as wrong choices.
 */
export function buildWordSteps(
  words: StopWord[],
  exercises: WordExercise[],
  { only, random = Math.random }: { only?: number[]; random?: () => number } = {},
): WordStep[] {
  if (!words.length) return [];
  const targets = (only?.length ? only : words.map((_, i) => i)).filter((i) => i < words.length);
  const steps: WordStep[] = targets.map((word) => ({ type: "learn", word }));
  const canChoose = words.length >= 2;

  const understand = UNDERSTAND.filter((exercise) => exercises.includes(exercise));
  if (understand.length && canChoose) {
    shuffle(targets, random).forEach((word, i) => {
      const type = understand[i % understand.length] as "meaning" | "listen" | "reverse";
      steps.push({ type, word, options: wordOptions(words, word, random) });
    });
  }

  if (exercises.includes("match")) {
    let pool = shuffle(targets, random);
    if (pool.length < 3) {
      const extra = shuffle(
        words.map((_, i) => i).filter((i) => !pool.includes(i)),
        random,
      ).slice(0, 3 - pool.length);
      pool = [...pool, ...extra];
    }
    for (const group of matchGroups(pool)) steps.push({ type: "match", words: group });
  }

  const letters: WordStep[] = [];
  if (exercises.includes("letters")) {
    for (const word of shuffle(targets, random)) {
      const tiles = letterTiles(words[word].word, random);
      if (tiles) letters.push({ type: "letters", word, tiles });
      if (letters.length === PRACTISE_LIMIT.letters) break;
    }
  }
  const blanks: WordStep[] = [];
  if (exercises.includes("blank") && canChoose) {
    for (const word of shuffle(targets, random)) {
      const parts = blankSentence(words[word]);
      if (parts)
        blanks.push({ type: "blank", word, options: wordOptions(words, word, random), ...parts });
      if (blanks.length === PRACTISE_LIMIT.blank) break;
    }
  }
  // Letters and gaps take turns so two of the same kind rarely follow each other.
  for (let i = 0; i < Math.max(letters.length, blanks.length); i++) {
    if (letters[i]) steps.push(letters[i]);
    if (blanks[i]) steps.push(blanks[i]);
  }

  if (exercises.includes("speak")) {
    for (const word of shuffle(targets, random).slice(0, PRACTISE_LIMIT.speak))
      steps.push({ type: "speak", word });
  }
  return steps;
}

/** The words a step tests. */
export function stepWords(step: WordStep): number[] {
  return step.type === "match" ? step.words : [step.word];
}

/** How a finished round went: the graded steps right, and which words to review. */
export function wordRoundResult(
  steps: WordStep[],
  results: Record<number, { right: boolean; missed?: number[] }>,
): { right: number; graded: number; review: number[]; learnt: number[] } {
  let right = 0;
  let graded = 0;
  const review = new Set<number>();
  const seen = new Set<number>();
  steps.forEach((step, index) => {
    for (const word of stepWords(step)) seen.add(word);
    if (!isGraded(step)) return;
    const result = results[index];
    if (!result) return;
    graded += 1;
    if (result.right) right += 1;
    else if (step.type === "match")
      for (const word of result.missed ?? step.words) review.add(word);
    else review.add(step.word);
  });
  const learnt = [...seen].filter((word) => !review.has(word)).sort((a, b) => a - b);
  return { right, graded, review: [...review].sort((a, b) => a - b), learnt };
}

/** A typed or built answer against the word (case, spacing and ß/ss ignored). */
export function sameWord(answer: string, word: string): boolean {
  return wordKey(answer) === wordKey(word);
}
