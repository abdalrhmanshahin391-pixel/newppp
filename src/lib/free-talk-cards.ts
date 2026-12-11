// The free conversation's flashcards (Dec 2026): before a new conversation the learner picks a
// subject and a sub-subject on their flashcards board; for the whole conversation, «احفظ» in the
// sentence panel (SentenceCoach) saves that sentence's correction and every way they opened into
// it. The front is always in the language being learned, never Arabic. Pure parts, tested with
// node (free-talk-cards.test.ts).
import type { CoachAnswer, CoachStyle } from "./sentence-coach.ts";

export type CardFaces = { front: string; back: string };

/** Where a conversation's cards go: a sub-subject of a subject on the flashcards board. */
export type CardPlace = { subject: string; sub: string };

const STYLE_ORDER: readonly CoachStyle[] = ["casual", "slang", "professional"];
const STYLE_NAMES: Record<CoachStyle, string> = {
  casual: "عادي",
  slang: "عامّي",
  professional: "رسمي",
};

const clean = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

/**
 * The cards one sentence panel saves: its correction (when the sentence had a mistake) and each
 * way that has been opened, in the tabs' order. `say`: the line was said in Arabic, so the front
 * is how it is said and the Arabic line goes on the back.
 */
export function coachCards({
  sentence,
  say,
  answers,
}: {
  sentence: string;
  say: boolean;
  answers: Partial<Record<CoachStyle, CoachAnswer>>;
}): CardFaces[] {
  const cards: CardFaces[] = [];
  const said = clean(sentence);
  const first = answers.casual;
  const corrected = clean(first?.corrected);
  if (!say && corrected && corrected.toLowerCase() !== said.toLowerCase()) {
    const why = clean(first?.why);
    cards.push({ front: corrected, back: [`الصح بدل: ${said}`, why].filter(Boolean).join("\n") });
  }
  for (const style of STYLE_ORDER) {
    const answer = answers[style];
    const version = clean(answer?.version);
    if (!version) continue;
    const head = say ? `${STYLE_NAMES[style]} · بدل: ${said}` : STYLE_NAMES[style];
    const note = clean(answer?.note);
    cards.push({ front: version, back: [head, note].filter(Boolean).join(" · ") });
  }
  // The same sentence twice (a way that matches the correction) is one card.
  const seen = new Set<string>();
  return cards.filter((card) => {
    const key = card.front.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

type Store = Pick<Storage, "getItem" | "setItem">;

const placeKey = (userId: string, conversationId: string) =>
  `uzywa-ft-place:${userId}:${conversationId}`;
const lastKey = (userId: string, language: string | null) =>
  `uzywa-ft-place-last:${userId}:${language ?? "-"}`;

function parse(raw: string | null): CardPlace | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<CardPlace>;
    const subject = clean(value.subject);
    const sub = clean(value.sub);
    return subject && sub ? { subject, sub } : null;
  } catch {
    return null;
  }
}

/** The place chosen for one conversation, or null. */
export function readPlace(store: Store, userId: string, conversationId: string) {
  try {
    return parse(store.getItem(placeKey(userId, conversationId)));
  } catch {
    return null;
  }
}

/** The last place chosen in this language: offered first for the next new conversation. */
export function readLastPlace(store: Store, userId: string, language: string | null) {
  try {
    return parse(store.getItem(lastKey(userId, language)));
  } catch {
    return null;
  }
}

/** Keeps the place for the conversation (when it has one yet) and as this language's last. */
export function writePlace(
  store: Store,
  userId: string,
  language: string | null,
  conversationId: string | null,
  place: CardPlace,
) {
  const value = JSON.stringify({ subject: clean(place.subject), sub: clean(place.sub) });
  try {
    if (conversationId) store.setItem(placeKey(userId, conversationId), value);
    store.setItem(lastKey(userId, language), value);
    return true;
  } catch {
    return false;
  }
}

/** «انحفظت ٣ بطاقات» in spoken Arabic. */
export function cardsCountText(n: number) {
  if (n === 1) return "بطاقة وحدة";
  if (n === 2) return "بطاقتين";
  const number = n.toLocaleString("ar-JO");
  return n <= 10 ? `${number} بطاقات` : `${number} بطاقة`;
}
