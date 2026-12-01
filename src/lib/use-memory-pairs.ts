
import { LANGUAGE_CHANGED_EVENT, langKey } from "@/lib/language-scope";

export type MemoryPair = {
  id: string;
  left: string;
  right: string;
  hint?: string;
  group?: string;
  misses: number;
};

export function memoryKey(subject: string, subtopic: string) {
  const slug = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "-");
  return langKey(`rita_mem_${slug(subject)}_${slug(subtopic)}`);
}

/* Tiny store so pair counts anywhere on the page stay in sync. */
let version = 0;
const listeners = new Set<() => void>();

function emit() {
  version += 1;
  listeners.forEach((l) => l());
}

// Another language's pairs are a different set: lists that cached counts must read again.
if (typeof window !== "undefined") {
  window.addEventListener(LANGUAGE_CHANGED_EVENT, () => emit());
}
