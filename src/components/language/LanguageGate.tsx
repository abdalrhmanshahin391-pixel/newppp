import type { ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { LanguageChooserCard } from "@/components/language/LanguagePicker";
import { useAuth } from "@/hooks/useAuth";
import { useLearningLanguage } from "@/hooks/useLearningLanguage";

/**
 * Pages that show language-specific material (flashcards, lessons, shared decks) ask a signed-in
 * learner to choose a language first. Guests and learners who have chosen see the page.
 */
export function LanguageGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { code, ready } = useLearningLanguage();
  if (!user || !ready || code !== null) return <>{children}</>;
  return (
    <div className="edith-premium min-h-screen bg-white text-[var(--pp-ink)]">
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-10 md:py-14">
        <LanguageChooserCard />
      </main>
    </div>
  );
}
