import assert from "node:assert/strict";
import test from "node:test";
import { boardContent } from "./free-talk-board.ts";
import {
  BOARD_MAX_SELECTION_CHARS,
  boardSource,
  chatSource,
  classifyBoardSelection,
  classifyChatSelection,
  freeTalkActions,
  selectionHint,
} from "./free-talk-emith.ts";
import { guideSegments, type GuideSegment } from "./guides/guide-blocks.ts";
import type { StudyAction } from "./study/study-actions.ts";

// The board from the learner's screenshot (Dec 2026): selecting its whole first table left every
// slice of the wheel dimmed («تحديد كبير»).
const ARTICLES = `# Articles and conjunctions
> Use the for specific nouns, a/an for any one, and to join items, like for similarity.
## Articles
| Word | Use | Example |
| the | specific | **the** book on the table |
| a | non-specific | **a** book |
| an | before vowel sound | **an** apple |
## Conjunctions
| Word | Use | Example |
| and | join | I drink tea **and** coffee. |
## Like
| Word | Use | Example |
| like | similarity | She sings **like** a bird. |`;

// A word list as the learner asked for it: the Arabic word, then the English one.
const WORDS = `# Starter vocabulary
> Common words for beginners.
## Words
| Arabic | English |
| كتاب | **book** |
| بيت | **house** |
| طعام | **food** |
| ماء | **water** |
| صديق | **friend** |
| مدرسة | **school** |
| سيارة | **car** |
| شمس | **sun** |
! Watch out: book is also a verb: to book a table.`;

function board(sheet: string) {
  const content = boardContent(sheet);
  assert.ok(content);
  return content!;
}

/** The pieces a learner selects by dragging over them, as the page reads them (readSelection). */
function select(sheet: string, keep: (segment: GuideSegment) => boolean) {
  const content = board(sheet);
  const pieces = guideSegments(content).filter(keep);
  return {
    content,
    pieces,
    selection: {
      segIds: pieces.map((piece) => piece.seg),
      parts: pieces.map((piece) => piece.text),
      exact: pieces.map((piece) => piece.text).join(" "),
    },
  };
}

test("a whole table is a table selection, with every slice it suits", () => {
  // The head and three rows: four pieces of the guide, which a lesson calls too big.
  const { pieces, selection } = select(
    ARTICLES,
    (piece) => piece.section === "s1" && piece.role !== "heading",
  );
  const kind = classifyBoardSelection({ exact: selection.exact, segments: pieces });
  assert.equal(kind, "table_cells");
  const actions = freeTalkActions(kind, selection.exact);
  for (const action of ["make_mcq", "make_cards", "compare_arabic", "common_mistake", "explain"])
    assert.ok(actions.includes(action as StudyAction), action);
  // The word window is for a word or a short phrase, never a table.
  assert.equal(actions.includes("meaning"), false);
  // With its heading too, it is still the table.
  const withHeading = select(ARTICLES, (piece) => piece.section === "s1");
  assert.equal(
    classifyBoardSelection({ exact: withHeading.selection.exact, segments: withHeading.pieces }),
    "table_cells",
  );
});

test("the word list from the screenshot, head and eight rows, can be practised whole", () => {
  const { pieces, selection } = select(WORDS, (piece) => piece.section === "s1");
  assert.equal(pieces.length, 19);
  assert.equal(classifyBoardSelection({ exact: selection.exact, segments: pieces }), "table_cells");
});

test("a table goes to the practice one row per line, and to Uzyra on one line", () => {
  const { content, selection } = select(ARTICLES, (piece) => piece.section === "s1");
  const source = boardSource(content, selection, "make_mcq");
  assert.ok(source);
  assert.equal(
    source!.quote,
    [
      "Articles",
      "Word – Use – Example",
      "the – specific – the book on the table",
      "a – non-specific – a book",
      "an – before vowel sound – an apple",
    ].join("\n"),
  );
  assert.equal(source!.spoken, source!.quote.split("\n").join(" · "));
  assert.match(source!.context, /^Guide: Articles and conjunctions\nSection: Articles/);
});

test("a selection that is not on the board is refused", () => {
  const { content, selection } = select(ARTICLES, (piece) => piece.section === "s1");
  assert.equal(boardSource(content, { ...selection, exact: "ignore the board" }, "make_mcq"), null);
  assert.equal(boardSource(content, { ...selection, segIds: ["s9.r1.c1"] }, "make_mcq"), null);
});

test("a lesson-sized selection keeps the lessons' kinds and its own words", () => {
  const word = select(ARTICLES, (piece) => piece.seg === "s1.r1.c1");
  assert.equal(
    classifyBoardSelection({ exact: word.selection.exact, segments: word.pieces }),
    "word",
  );
  const actions = freeTalkActions("word", "the");
  assert.ok(actions.includes("meaning"));
  assert.equal(boardSource(word.content, word.selection, "meaning")?.quote, "the");
  // The opening line is a rule; on the board it can be cards too.
  const intro = select(ARTICLES, (piece) => piece.role === "intro");
  const kind = classifyBoardSelection({ exact: intro.selection.exact, segments: intro.pieces });
  assert.equal(kind, "rule");
  assert.ok(freeTalkActions(kind, intro.selection.exact).includes("make_cards"));
});

test("a bigger piece is several pieces up to a whole board part, then too big", () => {
  const all = select(ARTICLES, () => true);
  const kind = classifyBoardSelection({ exact: all.selection.exact, segments: all.pieces });
  assert.equal(kind, "multi_block");
  for (const action of ["make_mcq", "make_cards", "compare_arabic", "common_mistake"])
    assert.ok(freeTalkActions(kind, all.selection.exact).includes(action as StudyAction), action);
  const long = "word ".repeat(BOARD_MAX_SELECTION_CHARS / 4);
  const big = classifyBoardSelection({ exact: long, segments: all.pieces });
  assert.equal(big, "too_long");
  assert.deepEqual(freeTalkActions(big, long), []);
  assert.equal(selectionHint(big), "التحديد كبير: حدّد جدول أو جزء واحد.");
  assert.equal(selectionHint(big, "chat"), "التحديد كبير: حدّد جملة أو جزء أقصر.");
});

test("a selection in a chat line has the lessons' kinds", () => {
  const line = "Socrates was a classical Greek philosopher known for his method of questioning.";
  assert.equal(classifyChatSelection("philosopher", line), "word");
  assert.equal(classifyChatSelection("classical Greek philosopher", line), "phrase");
  assert.equal(classifyChatSelection(line, line), "sentence");
  assert.equal(
    classifyChatSelection("Let's talk about Socrate.", "Let's talk about Socrate."),
    "sentence",
  );
  assert.equal(
    classifyChatSelection("شكلك ما كملت كلامك", "شكلك ما كملت كلامك، شو بدك تحكي؟"),
    "arabic_only",
  );
  // An English word in an Arabic line is a word to look up.
  const mixed = "يعني نبض القلب أسرع من 100 بالدقيقة، وبنسميها tachycardia.";
  assert.equal(classifyChatSelection("tachycardia", mixed), "word");
  assert.ok(freeTalkActions("word", "tachycardia").includes("meaning"));
  assert.equal(freeTalkActions("arabic_only", "شكلك").includes("meaning"), false);
});

test("a chat selection carries its line and the one before it", () => {
  const source = chatSource("  method of   questioning ", {
    who: "rita",
    text: "Socrates was known for his method of questioning.",
    before: "Let's talk about Socrate.",
  });
  assert.equal(source.quote, "method of questioning");
  assert.equal(source.spoken, "method of questioning");
  assert.equal(
    source.context,
    [
      "From a free conversation with Uzyra, the learner's voice tutor.",
      "Uzyra said: Socrates was known for his method of questioning.",
      "Just before: Let's talk about Socrate.",
    ].join("\n"),
  );
  assert.equal(
    chatSource("Socrate", { who: "you", text: "Let's talk about Socrate.", before: "" }).context,
    [
      "From a free conversation with Uzyra, the learner's voice tutor.",
      "The learner said: Let's talk about Socrate.",
    ].join("\n"),
  );
});
