// Saving a whole lesson's words (and its own sentences) as flashcards after its exercises
// (Dec 2026). The learner picks a subject and a sub-subject of their own board; the subject they
// picked last time is suggested again, with the lesson's title as the sub-subject, so each lesson
// lands in its own sub-subject under one subject. Cards already in that sub-subject are not added
// twice, and a save counts only once the cards read back from storage.
import { spokenWord, type PoolSentence, type StopWord } from "./path-words.ts";
import { CARD_LIMIT, readCards, writeCards, type FlashCardItem } from "./use-flashcards.ts";
import { newCards, same } from "./study/practice-save.ts";
import { langKey } from "./language-scope.ts";

export type LessonCardFace = { front: string; back: string };
export type LessonCardPlace = { subject: string; sub: string };

/** The subject suggested the first time (the one the words page always used). */
export const DEFAULT_LESSON_SUBJECT = "كلمات الدروس";
/** The learner's last chosen subject, per language (a `rita_` key, so it follows their account). */
const PLACE_KEY = "rita_lesson_cards_subject";

/** Every word of the lesson, then the lesson's own sentences: one card each, in lesson order. */
export function lessonCardFaces(words: StopWord[], pool: PoolSentence[]): LessonCardFace[] {
  const faces = words.map((word) => ({
    front: spokenWord(word),
    back: [
      `${word.emoji ? `${word.emoji} ` : ""}${word.meaning}`,
      word.plural ? `الجمع: die ${word.plural}` : "",
      word.example ? `\n${word.example}` : "",
      word.example_ar,
    ]
      .filter(Boolean)
      .join("\n"),
  }));
  for (const sentence of pool)
    if (sentence.sentence !== undefined)
      faces.push({ front: sentence.text, back: sentence.meaning });
  return faces.filter((face) => face.front.trim() && face.back.trim());
}

/** Where to suggest saving: the subject chosen last time (or the default) and the lesson's title. */
export function suggestedPlace(lastSubject: string | null, title: string): LessonCardPlace {
  return {
    subject: lastSubject?.trim() || DEFAULT_LESSON_SUBJECT,
    sub: (title.trim() || "كلمات").slice(0, 60),
  };
}

export type MergeResult = { cards: FlashCardItem[]; added: number; already: number; full: boolean };

/** The topic's cards with the lesson's new ones added after them (none twice, up to the limit). */
export function mergeLessonCards(
  existing: FlashCardItem[],
  faces: LessonCardFace[],
  makeId: () => string,
  limit = CARD_LIMIT,
): MergeResult {
  const { add, skipped } = newCards(existing, faces);
  const room = Math.max(0, limit - existing.length);
  const kept = add.slice(0, room);
  return {
    cards: [...existing, ...kept.map((face) => ({ id: makeId(), ...face }))],
    added: kept.length,
    already: skipped,
    full: kept.length < add.length,
  };
}

let counter = 0;
const freshId = () =>
  `${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export type SaveResult = { ok: boolean; added: number; already: number; full: boolean };

/**
 * Writes the lesson's cards into one sub-subject (the place must already be on the board) and
 * checks they really are there by reading them back.
 */
export function saveLessonCards(place: LessonCardPlace, faces: LessonCardFace[]): SaveResult {
  const existing = readCards(place.subject, place.sub);
  const merged = mergeLessonCards(existing, faces, freshId);
  const written = !merged.added || writeCards(place.subject, place.sub, merged.cards);
  const there = new Set(readCards(place.subject, place.sub).map((card) => same(card.front)));
  const ok =
    written && merged.cards.slice(existing.length).every((card) => there.has(same(card.front)));
  return { ok, added: merged.added, already: merged.already, full: merged.full };
}

export function lastLessonSubject(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(langKey(PLACE_KEY));
  } catch {
    return null;
  }
}

export function rememberLessonSubject(subject: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(langKey(PLACE_KEY), subject);
  } catch {
    /* private mode: the suggestion falls back to the default */
  }
}
