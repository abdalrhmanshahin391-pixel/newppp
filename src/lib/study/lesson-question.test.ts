import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_QUESTION_CHARS,
  askInstructions,
  cleanQuestion,
  guideText,
  recentChat,
} from "./lesson-question.ts";

test("a question is one clean line, never empty spaces or control characters", () => {
  assert.equal(cleanQuestion("  شو\nيعني \u0007 base form؟  "), "شو يعني base form؟");
  assert.equal(cleanQuestion("   "), "");
  assert.equal(cleanQuestion("x".repeat(900)).length, MAX_QUESTION_CHARS);
});

test("the guide is read in order, a line per section, and cut at its limit", () => {
  const text = guideText("Simple present", [
    { section: null, text: "We use it for habits." },
    { section: "s1", text: "Form" },
    { section: "s1", text: "She works every day." },
    { section: "s2", text: "Spelling" },
  ]);
  assert.equal(
    text,
    "Title: Simple present\nWe use it for habits.\n[s1] Form · She works every day.\n[s2] Spelling",
  );
  assert.ok(guideText("", [{ section: "s1", text: "a".repeat(9000) }], 100).length <= 101);
});

test("only the last four lines of the chat go with the question", () => {
  const lines = ["1", "2", "3", "4", "5"].map((n, i) => ({
    role: i % 2 ? ("rita" as const) : ("you" as const),
    text: `line ${n}`,
  }));
  assert.equal(recentChat(lines), "Uzyra: line 2\nLearner: line 3\nUzyra: line 4\nLearner: line 5");
});

test("the answer follows the explanation language and stays on the guide", () => {
  assert.match(askInstructions("ar"), /Jordanian Arabic/);
  assert.match(askInstructions("en"), /simple English/);
  assert.match(askInstructions("automatic"), /language of the question/);
  assert.match(askInstructions("ar"), /never invent a rule/);
  assert.match(askInstructions("ar"), /never إنتَ or إنتِ/);
});
