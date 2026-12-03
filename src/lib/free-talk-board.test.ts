import assert from "node:assert/strict";
import test from "node:test";
import {
  boardContent,
  boardSuggestions,
  boardsFrom,
  circleLine,
  hasBoardMarker,
} from "./free-talk-board.ts";
import { guideSegments } from "./guides/guide-blocks.ts";

const PRESENT = `# Present simple
> We use the present simple for habits, routines and facts.
## Form
| Subject | Verb |
|---|---|
| I / you / we / they | work |
| he / she / it | work**s** |
## When we use it
* Habits: I **drink** coffee every morning.
* Facts: Water **boils** at 100 °C.
## Spelling
- Most verbs: add -s
= work → work**s**
- -ch, -sh, -o: add -es
= watch → watch**es**
= go → go**es**
! Watch out: after does the verb has no -s: Does she **work**?
ع: بالعربي ما في فعل مساعد بالسؤال، بس بالإنجليزي لازم do أو does.`;

test("Uzyra's lines become a lesson guide, in the order she wrote them", () => {
  const board = boardContent(PRESENT);
  assert.ok(board);
  if (!board) return;
  assert.equal(board.title, "Present simple");
  // The taught term is marked in the opening line, as in the lessons.
  assert.equal(board.intro, "We use the [[present simple]] for habits, routines and facts.");
  assert.deepEqual(
    board.sections.map((section) => [section.kind, section.heading]),
    [
      ["table", "Form"],
      ["usage", "When we use it"],
      ["rules", "Spelling"],
    ],
  );
  const table = board.sections[0];
  assert.equal(table.kind, "table");
  if (table.kind === "table") {
    assert.deepEqual(
      table.columns.map((column) => column.label),
      ["Subject", "Verb"],
    );
    assert.deepEqual(table.rows[1], ["he / she / it", "work{{s}}"]);
  }
  const usage = board.sections[1];
  if (usage.kind === "usage")
    assert.deepEqual(usage.items[0], {
      label: "Habits",
      example: "I {{drink}} coffee every morning.",
    });
  const rules = board.sections[2];
  if (rules.kind === "rules") {
    assert.deepEqual(rules.items[1], {
      rule: "-ch, -sh, -o: add -es",
      examples: ["watch → watch{{es}}", "go → go{{es}}"],
    });
  }
  assert.equal(board.callout, "Watch out: after does the verb has no -s: Does she {{work}}?");
  assert.match(board.arabic_note, /^بالعربي ما في فعل مساعد/);
  // Every piece is named, so the circle (Emith) can work on the board as on a lesson.
  const segments = guideSegments(board).map((segment) => segment.seg);
  assert.ok(
    segments.includes("s1.r2.c2") && segments.includes("s3.i2.e2") && segments.includes("a"),
  );
});

test("table heads take the lessons' colours: + − ? by meaning, the rest in turn", () => {
  const board = boardContent(
    "# Questions\n## Do and does\n| | I / you | he / she |\n| + | I work. | She works. |\n| − | I don't work. | She doesn't work. |\n| ? | Do you work? | Does she work? |",
  );
  assert.ok(board);
  if (!board) return;
  const table = board.sections[0];
  assert.equal(table.kind, "table");
  if (table.kind === "table") {
    assert.equal(table.row_headers, true);
    assert.deepEqual(
      table.columns.map((column) => column.tone),
      ["neutral", "green", "blue"],
    );
  }
  const signs = boardContent("## Forms\n| Positive | Negative | Question |\n| a | b | c |");
  const head = signs?.sections[0];
  if (head?.kind === "table")
    assert.deepEqual(
      head.columns.map((column) => column.tone),
      ["positive", "negative", "question"],
    );
});

test("a board written loosely still shows: short rows filled, lone lines carded, no markup kept", () => {
  const board = boardContent(
    "# Since and for\nSince is a point in time; for is a length of time.\n## Use\n| Word | Example |\n| since | since **2020** |\n| for |\nI have lived here for two years.\n- No example here\n= <b>since</b> Monday",
  );
  assert.ok(board);
  if (!board) return;
  assert.equal(board.intro, "Since is a point in time; for is a length of time.");
  const table = board.sections[0];
  if (table.kind === "table") assert.deepEqual(table.rows[1], ["for", "—"]);
  // A plain line after a table goes into a card; a rule may come with no example.
  assert.equal(board.sections[1].kind, "usage");
  const rules = board.sections[2];
  if (rules.kind === "rules") {
    assert.deepEqual(rules.items[0], {
      rule: "No example here",
      examples: ["‹b›since‹/b› Monday"],
    });
  }
  assert.ok(!JSON.stringify(board).includes("<"));
});

test("nothing to lay out: no guide (the plain sheet shows instead)", () => {
  assert.equal(boardContent(""), null);
  assert.equal(boardContent("# Only a title"), null);
  // An Arabic note that is not Arabic is left out rather than refused.
  const board = boardContent("# A\n## B\n* x: y\nع: not arabic");
  assert.equal(board?.arabic_note, "");
});

test("each of Uzyra's replies with a board is one board, oldest first", () => {
  const boards = boardsFrom([
    { id: "1", role: "you", text: "اشرحلي present simple" },
    { id: "2", role: "rita", text: `هيني كتبتلك القاعدة على اليمين.\n[[SHEET]]\n${PRESENT}` },
    { id: "3", role: "rita", text: "تمام." },
    { id: "4", role: "rita", text: "على اللوح.\n[[SHEET]]\n# Odd\njust words" },
  ]);
  assert.deepEqual(
    boards.map((board) => [board.id, board.title, board.parts, Boolean(board.content)]),
    [
      ["2", "Present simple", 3, true],
      ["4", "Odd", 1, true],
    ],
  );
  assert.ok(hasBoardMarker("كتبت.\n[[ sheet ]]\n# T"));
  assert.ok(!hasBoardMarker("كتبت."));
});

test("the circle's voice slices reach Uzyra as a request line", () => {
  assert.equal(circleLine("why_form", "work**s**"), "[ليش هيك؟] «work**s**»");
  assert.equal(
    circleLine("word_by_word", "Does  she «work»?", "en"),
    '[فكّك الجملة · English] «Does she "work"?»',
  );
  // «بالعربي» already names its language.
  assert.equal(circleLine("compare_arabic", "I work", "en"), "[بالعربي] «I work»");
  assert.ok(circleLine("try_aloud", "a ".repeat(400)).length < 340);
  assert.equal(boardSuggestions("de")[0], "اشرحلي Akkusativ");
  assert.equal(boardSuggestions(null).length, 3);
  // Words go on the board too: the empty board offers a word list to ask for.
  assert.equal(boardSuggestions("en")[2], "كلمات عن المطبخ");
});
