// Translated pages kept on this device («ترجم الصفحة»): opening one again shows it at once and costs
// nothing. At most KEEP_TRANSLATIONS pages; the oldest go first.
import { KEEP_TRANSLATIONS, type ArabicBlock } from "@/lib/book-page-translation";

const PREFIX = "uzyra-page-ar:";

export function readTranslation(key: string): ArabicBlock[] | null {
  try {
    const raw = window.localStorage.getItem(key);
    const value = raw ? (JSON.parse(raw) as { blocks?: unknown }) : null;
    return Array.isArray(value?.blocks) && value.blocks.length
      ? (value.blocks as ArabicBlock[])
      : null;
  } catch {
    return null;
  }
}

export function keepTranslation(key: string, blocks: ArabicBlock[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify({ at: Date.now(), blocks }));
    const kept: [string, number][] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k?.startsWith(PREFIX)) continue;
      try {
        kept.push([k, Number(JSON.parse(window.localStorage.getItem(k) ?? "{}").at) || 0]);
      } catch {
        kept.push([k, 0]);
      }
    }
    kept.sort((a, b) => a[1] - b[1]);
    for (const [k] of kept.slice(0, Math.max(0, kept.length - KEEP_TRANSLATIONS)))
      window.localStorage.removeItem(k);
  } catch {
    /* kept for this visit only */
  }
}
