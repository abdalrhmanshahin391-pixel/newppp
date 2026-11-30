import { LANGUAGE_CHANGED_EVENT, langKey } from "@/lib/language-scope";

export type StudyOption = {
  letter: string;
  body: string;
  is_correct: boolean;
  wrong_reason: string;
};

export type StudyQuestion = {
  id: string;
  stem: string;
  options: StudyOption[];
  correct_explanation: string;
  reference_note: string;
};

export function questionKey(subject: string, subtopic: string) {
  const slug = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "-");
  return langKey(`rita_q_${slug(subject)}_${slug(subtopic)}`);
}

let version = 0;
const listeners = new Set<() => void>();

function emitChanged() {
  version += 1;
  listeners.forEach((l) => l());
}

// Another language's questions are a different set: lists that cached counts must read again.
if (typeof window !== "undefined") {
  window.addEventListener(LANGUAGE_CHANGED_EVENT, () => emitChanged());
}
