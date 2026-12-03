// The free conversation's grammar board (Dec 2026). When the learner asks for a grammar rule or a set
// of words, Uzyra says one line and writes it after [[SHEET]] in a few simple lines
// (voice-agent/rita_free_talk_prompt.py; a word list is a table | Arabic | the word |):
//   # Title                      > what it is and when it is used
//   ## Section heading           | head | head |  then  | cell | cell |  per row
//   * Label: an example          - a short rule   then  = an example of it
//   ! Watch out: …               ع: how Arabic says it
// This turns those lines into a lesson guide (guide-content.ts), so the board is drawn by the same
// template as the lessons (GuideFrame) and the study circle (Emith) works on it the same way. Pure:
// tested with node (free-talk-board.test.ts). Nothing here throws: a board that cannot be laid out
// as a guide is shown as Uzyra's plain sheet instead.
import { splitSheet } from "./rita-sheet.ts";
import {
  GuideContentSchema,
  MAX_SECTIONS_PER_SLIDE,
  normalizeGuideReply,
  plainText,
  type GuideContent,
  type Tone,
} from "./guides/guide-content.ts";

/** From this width the board sits beside the chat; below it, it slides up as a sheet. */
export const BOARD_SIDE_MIN = 900;

export type FreeBoard = {
  /** Uzyra's reply the board came with (its message id). */
  id: string;
  /** For the board's tab and the card in the chat. */
  title: string;
  /** The board as a lesson guide, or null when only the plain sheet could be read. */
  content: GuideContent | null;
  /** The lines as Uzyra wrote them. */
  sheet: string;
  /** How many parts (sections) it has. */
  parts: number;
};

type RawSection =
  | { kind: "table"; heading: string; head: string[] | null; rows: string[][] }
  | { kind: "usage"; heading: string; items: { label: string; example: string }[] }
  | { kind: "rules"; heading: string; items: { rule: string; examples: string[] }[] };

const MAX_LINES = 80;
const MAX_SECTIONS = MAX_SECTIONS_PER_SLIDE * 2;
const ARABIC = /[\u0600-\u06FF]/;

/**
 * One line of the board as guide text: the guide's own tags are taken out (a board can never style
 * itself), **bold** becomes the guide's stressed part, and angle brackets become look-alikes (the
 * guide refuses markup).
 */
function clean(value: string): string {
  return (
    value
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ")
      .replace(/\[\[|\]\]|\{\{|\}\}/g, "")
      .replace(/\/{2,}/g, "/")
      .replace(/</g, "‹")
      .replace(/>/g, "›")
      .replace(/\*\*([^*]+)\*\*/g, "{{$1}}")
      .replace(/\*\*/g, "")
      .replace(/\s+/g, " ")
      .trim()
  );
}

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => clean(cell));
}

const isDivider = (line: string) => /^\|?[\s:|-]+\|?$/.test(line.trim()) && line.includes("-");

/** "Habits: I drink coffee" → a label and its example; no short label → the example alone. */
function usageItem(text: string): { label: string; example: string } {
  const at = text.indexOf(":");
  if (at > 0 && at <= 40 && text.slice(at + 1).trim())
    return { label: text.slice(0, at).trim(), example: text.slice(at + 1).trim() };
  return { label: "", example: text };
}

/** A table head's colour: + / − / ? and their words get the guide's own tones, the rest take turns. */
function toneOf(label: string, index: number): Tone {
  const text = plainText(label).trim().toLowerCase();
  if (/^(\+|✓|positive|affirmative|positiv|bejaht)/.test(text)) return "positive";
  if (/^(−|–|-|negative|negativ|verneint)/.test(text)) return "negative";
  if (/^(\?|questions?|fragen?)/.test(text)) return "question";
  return (["neutral", "green", "blue", "green", "blue"] as const)[index] ?? "neutral";
}

const DEFAULT_HEADING: Record<RawSection["kind"], string> = {
  table: "Form",
  usage: "When we use it",
  rules: "Rules",
};

/** The board's lines read into sections; the order and the words are kept as written. */
function readLines(sheet: string) {
  let title = "";
  const intro: string[] = [];
  const callout: string[] = [];
  const arabic: string[] = [];
  const sections: RawSection[] = [];
  // A heading waiting for its first line; the section it names starts with that line.
  let heading: string | null = null;
  let current: RawSection | null = null;
  const open = <K extends RawSection["kind"]>(kind: K): Extract<RawSection, { kind: K }> => {
    if (current?.kind === kind && heading === null)
      return current as Extract<RawSection, { kind: K }>;
    const next = (kind === "table"
      ? { kind, heading: heading ?? "", head: null, rows: [] }
      : { kind, heading: heading ?? "", items: [] }) as unknown as Extract<RawSection, { kind: K }>;
    heading = null;
    current = next;
    sections.push(next);
    return next;
  };
  for (const raw of sheet.split("\n").slice(0, MAX_LINES)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^#{2,}/.test(line)) {
      heading = clean(line.replace(/^#+\s*/, ""));
      current = null;
      continue;
    }
    if (line.startsWith("#")) {
      const text = clean(line.replace(/^#+\s*/, ""));
      // A second title reads as a section heading.
      if (!title) title = text;
      else {
        heading = text;
        current = null;
      }
      continue;
    }
    if (line.startsWith(">")) {
      const text = clean(line.slice(1));
      if (text) intro.push(text);
      continue;
    }
    if (/^ع\s*[:：]/.test(line)) {
      const text = clean(line.replace(/^ع\s*[:：]\s*/, ""));
      if (text) arabic.push(text);
      continue;
    }
    if (line.startsWith("!")) {
      const text = clean(line.slice(1));
      if (text) callout.push(text);
      continue;
    }
    if (line.startsWith("|")) {
      if (isDivider(line)) continue;
      const row = cells(line);
      if (!row.some(Boolean)) continue;
      const table = open("table");
      if (!table.head) table.head = row;
      else table.rows.push(row);
      continue;
    }
    if (/^[*•]\s/.test(line)) {
      const text = clean(line.replace(/^[*•]\s*/, ""));
      if (text) open("usage").items.push(usageItem(text));
      continue;
    }
    if (/^[-–]\s/.test(line)) {
      const text = clean(line.replace(/^[-–]\s*/, ""));
      if (text) open("rules").items.push({ rule: text, examples: [] });
      continue;
    }
    if (line.startsWith("=")) {
      const text = clean(line.slice(1));
      if (!text) continue;
      // (Read through a cast: TypeScript does not see `open` change it.)
      const rules = heading === null ? (current as RawSection | null) : null;
      const last = rules?.kind === "rules" ? rules.items[rules.items.length - 1] : undefined;
      if (last) last.examples.push(text);
      else open("usage").items.push({ label: "", example: text });
      continue;
    }
    // A plain line: the opening sentence before anything else, then a line in a card.
    const text = clean(line);
    if (!text) continue;
    if (!sections.length && heading === null) intro.push(text);
    else open("usage").items.push({ label: "", example: text });
  }
  return { title, intro, callout, arabic, sections };
}

/** A raw section as the guide's data, or null when nothing in it can be shown. */
function guideSection(section: RawSection): Record<string, unknown> | null {
  const heading = section.heading || DEFAULT_HEADING[section.kind];
  if (section.kind === "usage") {
    const items = section.items.filter((item) => item.example).slice(0, 6);
    return items.length ? { kind: "usage", heading, items } : null;
  }
  if (section.kind === "rules") {
    const items = section.items.slice(0, 6).map((item) => ({
      rule: item.rule,
      // The guide needs one example under a rule; a rule written alone keeps an empty one.
      examples: item.examples.length ? item.examples.slice(0, 3) : [""],
    }));
    return items.length ? { kind: "rules", heading, items } : null;
  }
  const head = (section.head ?? []).slice(0, 5);
  const rows = section.rows.slice(0, 8);
  if (head.length < 2 || !rows.length) {
    // One column, or a head with no rows: the lines read better as a card.
    const lines = [head, ...rows].map((row) => row.filter(Boolean).join(" · ")).filter(Boolean);
    return lines.length
      ? {
          kind: "usage",
          heading: section.heading || DEFAULT_HEADING.usage,
          items: lines.slice(0, 6).map((example) => ({ label: "", example })),
        }
      : null;
  }
  const width = head.length;
  const even = rows.map((row) =>
    Array.from({ length: width }, (_, index) => row[index] ?? "").map((cell) => cell || "—"),
  );
  // The first column names the rows when its head is empty or its cells are only marks (+ − ?).
  const rowHeaders =
    !head[0] || even.every((row) => plainText(row[0]).replace(/\s/g, "").length <= 2);
  return {
    kind: "table",
    heading,
    row_headers: rowHeaders,
    columns: head.map((label, index) => ({ label, tone: toneOf(label, index) })),
    rows: even,
  };
}

/** The taught term in the opening sentence: the title, where the sentence names it. */
function markTerm(intro: string, title: string): string {
  const term = plainText(title).trim();
  if (!term || term.length > 40 || intro.includes("[[")) return intro;
  const at = intro.toLowerCase().indexOf(term.toLowerCase());
  if (at < 0) return intro;
  // Never inside a stressed part ({{…}}).
  const before = intro.slice(0, at);
  if ((before.match(/\{\{/g) ?? []).length !== (before.match(/\}\}/g) ?? []).length) return intro;
  return `${before}[[${intro.slice(at, at + term.length)}]]${intro.slice(at + term.length)}`;
}

const cache = new Map<string, GuideContent | null>();

/** The board as a lesson guide, or null when it cannot be laid out as one. */
export function boardContent(sheet: string): GuideContent | null {
  const key = sheet.trim();
  if (!key) return null;
  if (cache.has(key)) return cache.get(key) ?? null;
  const read = readLines(key);
  if (!read.sections.length && read.intro.length) {
    read.sections.push({
      kind: "rules",
      heading: read.title || "Grammar",
      items: read.intro.splice(0).map((rule) => ({ rule, examples: [] })),
    });
  }
  const sections = read.sections
    .map(guideSection)
    .filter((section): section is Record<string, unknown> => Boolean(section))
    .slice(0, MAX_SECTIONS);
  let content: GuideContent | null = null;
  if (sections.length) {
    const title = read.title || String(sections[0].heading ?? "") || "Grammar";
    // More than one page of sections: the board turns pages like the lessons' slides.
    const slides =
      sections.length > MAX_SECTIONS_PER_SLIDE
        ? [
            { title, count: MAX_SECTIONS_PER_SLIDE },
            {
              title: String(sections[MAX_SECTIONS_PER_SLIDE].heading ?? title),
              count: sections.length - MAX_SECTIONS_PER_SLIDE,
            },
          ]
        : undefined;
    const arabic = read.arabic.join(" ");
    const raw = normalizeGuideReply({
      title,
      // The guide always has an opening line; a board written without one keeps a blank one.
      intro: markTerm(read.intro.join(" "), title) || "\u200b",
      sections,
      ...(slides ? { slides } : {}),
      callout: read.callout.join(" "),
      arabic_note: ARABIC.test(arabic) ? arabic : "",
    });
    const parsed = GuideContentSchema.safeParse(raw);
    content = parsed.success ? parsed.data : null;
  }
  if (cache.size > 60) cache.delete(cache.keys().next().value as string);
  cache.set(key, content);
  return content;
}

/** The title Uzyra wrote, for a board that could not be laid out as a guide. */
function sheetTitle(sheet: string): string {
  const line = sheet
    .split("\n")
    .map((item) => item.trim())
    .find((item) => item.startsWith("#"));
  return line ? plainText(clean(line.replace(/^#+\s*/, ""))) : "";
}

/** Every board in the conversation, oldest first: one for each of Uzyra's replies with a sheet. */
export function boardsFrom(
  messages: readonly { id: string; role: string; text: string }[],
): FreeBoard[] {
  const boards: FreeBoard[] = [];
  for (const message of messages) {
    if (message.role !== "rita") continue;
    const { sheet } = splitSheet(message.text);
    if (!sheet) continue;
    const content = boardContent(sheet);
    boards.push({
      id: message.id,
      title: (content ? plainText(content.title) : sheetTitle(sheet)) || "Grammar",
      content,
      sheet,
      parts: content?.sections.length ?? 0,
    });
  }
  return boards;
}

/** True once the reply has started its board (the marker is there), while it is still written. */
export function hasBoardMarker(text: string): boolean {
  return /\[\[\s*sheet\s*\]\]/i.test(text);
}

/** What the empty board offers to ask for, in the language being learned: two rules and words. */
export function boardSuggestions(learning: string | null): string[] {
  if (learning === "de")
    return ["اشرحلي Akkusativ", "der, die, das: كيف بعرف؟", "كلمات ألماني عن المطبخ"];
  if (learning === "en" || !learning)
    return ["اشرحلي present simple", "الفرق بين since و for", "كلمات عن المطبخ"];
  return ["اشرحلي أهم قاعدة للمبتدئين", "كيف بسأل سؤال؟", "كلمات للمبتدئين"];
}

/**
 * The board's circle slices that Uzyra answers aloud in the call, with the label she reads in the
 * request line ("[ليش هيك؟] «works»", see the free-talk prompt). Their places on the wheel are the
 * lessons' places; "try_aloud" takes the top one, where the lessons' whiteboard was.
 */
export const VOICE_SLICES = {
  try_aloud: "جرّبها بصوتك",
  compare_arabic: "بالعربي",
  why_form: "ليش هيك؟",
  word_by_word: "فكّك الجملة",
  common_mistake: "انتبه للغلطة",
} as const;
export type VoiceSlice = keyof typeof VOICE_SLICES;

export const MAX_ASK_QUOTE = 300;

/**
 * The line sent to Uzyra for a voice slice: its label (and the language to explain in, when the
 * learner chose one) and the selected words in quotes.
 */
export function circleLine(
  slice: VoiceSlice,
  quote: string,
  language: "ar" | "en" | "automatic" = "automatic",
): string {
  const words = quote.replace(/\s+/g, " ").replace(/[«»]/g, '"').trim();
  const short =
    words.length > MAX_ASK_QUOTE
      ? `${words.slice(0, MAX_ASK_QUOTE).replace(/\s+\S*$/, "")}…`
      : words;
  const named =
    slice !== "compare_arabic" && language !== "automatic"
      ? ` · ${language === "en" ? "English" : "عربي"}`
      : "";
  return `[${VOICE_SLICES[slice]}${named}] «${short}»`;
}
