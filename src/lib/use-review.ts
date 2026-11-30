import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useServerFn } from "@tanstack/react-start";
import { FLASHCARD_SUBJECTS_KEY } from "@/lib/use-study-subjects";
import { langKey } from "@/lib/language-scope";
import { readCards, useCardsVersion, type FlashCardItem } from "@/lib/use-flashcards";
import {
  studyOverview,
  type Overview,
  type ReviewRow,
} from "@/lib/review.functions";
import { useAuth } from "@/hooks/useAuth";

export type CardRef = { id: string; subject: string; sub: string };
export type QueueItem = { row: ReviewRow; card: FlashCardItem };

/** Every flashcard on this device, tagged with where it lives. */
export function collectAllCards(): { refs: CardRef[]; byId: Map<string, FlashCardItem> } {
  const refs: CardRef[] = [];
  const byId = new Map<string, FlashCardItem>();
  if (typeof window === "undefined") return { refs, byId };
  try {
    const raw = window.localStorage.getItem(langKey(FLASHCARD_SUBJECTS_KEY));
    const subjects: { name: string; subs?: { name: string }[] }[] = raw ? JSON.parse(raw) : [];
    for (const subject of subjects ?? []) {
      for (const sub of subject.subs ?? []) {
        for (const card of readCards(subject.name, sub.name)) {
          refs.push({ id: card.id, subject: subject.name, sub: sub.name });
          byId.set(card.id, card);
        }
      }
    }
  } catch {
    /* ignore */
  }
  return { refs, byId };
}

/** Due counts, streak, forecast and today's progress for the signed-in student. */
export function useStudyOverview() {
  const { user } = useAuth();
  const version = useCardsVersion();
  const overview = useServerFn(studyOverview);

  const ids = useMemo(() => {
    void version;
    return collectAllCards().refs.map((r) => r.id);
  }, [version]);

  return useQuery<Overview>({
    queryKey: ["study-overview", user?.id ?? "anon", ids.length],
    enabled: !!user,
    staleTime: 30_000,
    queryFn: () => overview({ data: { cardIds: ids } }),
  });
}

export type ReviewScope = { subject?: string; sub?: string } | undefined;
