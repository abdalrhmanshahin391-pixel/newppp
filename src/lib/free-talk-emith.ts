// What the study circle (Emith) does with a selection on the free conversation's page (Dec 2026).
// The circle works on two places: the board (a lesson guide, FreeTalkBoard.tsx) and the chat (one
// line of Uzyra's or of the learner's, FreeTalkEmith.tsx). The board takes bigger selections than a
// lesson does: on the live site a learner selected a whole table and every slice stayed dimmed
// ("تحديد كبير": a table's head and three rows are four pieces, a lesson allows three). A table's
// rows go to the practice model one per line instead of run together. Pure: tested with node
// (free-talk-emith.test.ts).
import { guideSegments, normalizeStudyText, type GuideSegment } from "./guides/guide-blocks.ts";
import type { GuideContent } from "./guides/guide-content.ts";
import { MAX_PHRASE_CHARS } from "./rita-phrase.ts";
import {
  availableActions,
  classifySelection,
  type SelectionKind,
  type StudyAction,
} from "./study/study-actions.ts";
import { MAX_SELECTION_CHARS } from "./study/study-limits.ts";
import { buildStudyContext, MAX_CONTEXT_CHARS, selectionMatches } from "./study/study-resolve.ts";

/** A whole table or a whole part of the board (a board's longest part is well under this). */
export const BOARD_MAX_SELECTION_CHARS = 1200;
/** The named pieces one board selection may touch: a table of 8 rows and 4 columns with its head. */
export const BOARD_MAX_PIECES = 48;
/** What the page may send for practice: a board selection laid out in rows (a few more marks). */
export const MAX_PRACTICE_QUOTE = 1600;

/** The chat's lines: Uzyra's answers and the learner's own words (RitaRealtimeV3.tsx). */
export const CHAT_LINE = "[data-chat-line]";

const CELL_ROLES = new Set<string>(["cell", "label", "rowlabel"]);
const LETTER = /\p{L}/u;
const LATIN = /[A-Za-zÀ-ÿ]/;

type Piece = Pick<GuideSegment, "seg" | "block" | "role" | "lang" | "text">;

/** Cells of a table (its head too, and its heading at most), more than one: a table selection. */
function tableOnly(pieces: Piece[]): boolean {
  const cells = pieces.filter((piece) => CELL_ROLES.has(piece.role)).length;
  return (
    cells > 1 && pieces.every((piece) => CELL_ROLES.has(piece.role) || piece.role === "heading")
  );
}

/**
 * The kind of a selection on the board. A lesson-sized one keeps the lessons' kinds (a word, a
 * phrase, a rule...); a table of any number of rows is table cells, and a bigger piece of a part
 * is several pieces, up to a whole part. Only more than that is too big.
 */
export function classifyBoardSelection(input: { exact: string; segments: Piece[] }): SelectionKind {
  const exact = input.exact.trim();
  const pieces = input.segments;
  if (!exact || !LETTER.test(exact) || !pieces.length) return "non_text";
  if (exact.length > BOARD_MAX_SELECTION_CHARS || pieces.length > BOARD_MAX_PIECES)
    return "too_long";
  const blocks = new Set(pieces.map((piece) => piece.block));
  if (exact.length <= MAX_SELECTION_CHARS && blocks.size <= 3 && !tableOnly(pieces))
    return classifySelection(input);
  if (pieces.every((piece) => piece.lang === "ar") || !LATIN.test(exact)) return "arabic_only";
  if (tableOnly(pieces)) return "table_cells";
  return "multi_block";
}

/** The kind of a selection inside one line of the chat (the whole line is the piece around it). */
export function classifyChatSelection(exact: string, line: string): SelectionKind {
  const text = normalizeStudyText(line);
  return classifySelection({
    exact: normalizeStudyText(exact),
    segments: [
      {
        seg: "chat",
        block: "chat",
        role: "example",
        lang: LATIN.test(text) ? "target" : "ar",
        text,
      },
    ],
  });
}

/**
 * The circle's slices that work on a selection of this kind. The lessons' list, with two more for
 * a bigger piece of the board (how Arabic says it, the mistake to avoid), flashcards wherever
 * questions work (a rule may be a card on the board, see free-talk-board.functions.ts), and the
 * word window only for a short phrase in the language being learned.
 */
export function freeTalkActions(kind: SelectionKind | null, exact: string): StudyAction[] {
  if (!kind) return [];
  const actions = availableActions(kind).filter((action) => action !== "report");
  if (kind === "multi_block") actions.push("compare_arabic", "common_mistake");
  if (actions.includes("make_mcq") && !actions.includes("make_cards")) actions.push("make_cards");
  return actions.filter(
    (action) =>
      action !== "meaning" ||
      (LATIN.test(exact) && exact.length <= MAX_PHRASE_CHARS && kind !== "table_cells"),
  );
}

/** The wheel's line under the selection: what to select for the dimmed slices. */
export function selectionHint(
  kind: SelectionKind | null,
  where: "board" | "chat" = "board",
): string | undefined {
  if (kind === "word") return "لتفكيك التركيب، حدّد جملة أو عبارة.";
  if (kind === "sentence") return "للمعنى أو سبب الصيغة، حدّد كلمة أو عبارة داخل الجملة.";
  if (kind === "too_long")
    return where === "chat"
      ? "التحديد كبير: حدّد جملة أو جزء أقصر."
      : "التحديد كبير: حدّد جدول أو جزء واحد.";
  return undefined;
}

/** What a slice is made from. */
export type EmithSource = {
  /** For the practice and the word window: a table's rows one per line, its cells joined. */
  quote: string;
  /** For the line Uzyra answers aloud ("[بالعربي] «…»"): the same on one line. */
  spoken: string;
  /** The lines around it, for the practice model. */
  context: string;
};

/**
 * A board selection checked against the board (every word must be in the named pieces) and laid
 * out for the slices; null when it does not match the board or is too big.
 */
export function boardSource(
  content: GuideContent,
  selection: { segIds: string[]; parts?: string[]; exact: string },
  action: StudyAction,
): EmithSource | null {
  const all = guideSegments(content);
  const byId = new Map(all.map((segment) => [segment.seg, segment]));
  const ids = [...new Set(selection.segIds)];
  if (!ids.length || ids.length > BOARD_MAX_PIECES) return null;
  const chosen: GuideSegment[] = [];
  for (const id of ids) {
    const segment = byId.get(id);
    if (!segment) return null;
    chosen.push(segment);
  }
  chosen.sort((a, b) => all.indexOf(a) - all.indexOf(b));
  const exact = normalizeStudyText(selection.exact);
  if (!exact || exact.length > BOARD_MAX_SELECTION_CHARS) return null;
  const parts =
    selection.parts && selection.parts.length === selection.segIds.length
      ? new Map(
          selection.segIds.map((id, index) => [
            id,
            normalizeStudyText(selection.parts?.[index] ?? ""),
          ]),
        )
      : undefined;
  if (!selectionMatches(exact, chosen, parts)) return null;
  const context = buildStudyContext(content, all, chosen, action, []);
  if (!tableOnly(chosen)) return { quote: exact, spoken: exact, context };
  // A table: its heading, then each row on its own line with its cells joined (the head row too).
  const lines: string[] = [];
  for (const block of new Set(chosen.map((segment) => segment.block))) {
    const pieces = chosen.filter((segment) => segment.block === block);
    if (pieces.every((segment) => segment.role === "heading")) {
      lines.push(...pieces.map((segment) => segment.text));
      continue;
    }
    const cells = pieces.map((segment) => parts?.get(segment.seg) || segment.text).filter(Boolean);
    if (cells.length) lines.push(cells.join(" – "));
  }
  return { quote: lines.join("\n"), spoken: lines.join(" · "), context };
}

/** The line a chat selection comes from: whose it is, its words, and the line before it. */
export type ChatLine = { who: "rita" | "you"; text: string; before: string };

/** A chat selection for the slices: the selected words, and the lines around them as context. */
export function chatSource(exact: string, line: ChatLine): EmithSource {
  const quote = normalizeStudyText(exact);
  const lines = [
    "From a free conversation with Uzyra, the learner's voice tutor.",
    `${line.who === "rita" ? "Uzyra said" : "The learner said"}: ${normalizeStudyText(line.text)}`,
  ];
  const before = normalizeStudyText(line.before);
  if (before) lines.push(`Just before: ${before}`);
  return { quote, spoken: quote, context: lines.join("\n").slice(0, MAX_CONTEXT_CHARS) };
}
