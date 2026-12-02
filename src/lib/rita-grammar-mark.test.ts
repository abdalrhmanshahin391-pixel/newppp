import assert from "node:assert/strict";
import test from "node:test";
import {
  asGrammarMark,
  hasArabic,
  readGrammarMark,
  shownMark,
  verdictOf,
} from "./rita-grammar-mark.ts";
import { stripModelNotes } from "./rita-model-notes.ts";

test("the mark at the start of a reply is read and taken off", () => {
  assert.deepEqual(readGrammarMark("[[OK]] Nice! What do you do there?"), {
    mark: "ok",
    text: "Nice! What do you do there?",
  });
  assert.deepEqual(readGrammarMark(' \n[[ fix ]]\nالصح: "I have worked"').mark, "fix");
  assert.equal(readGrammarMark("[[FIX]]").text, "");
});

test("no mark, or a mark that is not at the start, is not a mark", () => {
  assert.deepEqual(readGrammarMark("Nice!"), { mark: null, text: "Nice!" });
  assert.equal(readGrammarMark("Nice [[OK]]").mark, null);
  assert.equal(readGrammarMark("[[OK").mark, null); // still arriving
  assert.equal(readGrammarMark("[[SHEET]] x").mark, null);
});

test("the page never shows or saves the mark", () => {
  assert.equal(
    stripModelNotes("[[OK]] Nice! What do you do there?"),
    "Nice! What do you do there?",
  );
  assert.equal(
    stripModelNotes('[[FIX]] الصح: "I have worked there".\n[[SHEET]]\nrule'),
    'الصح: "I have worked there".\n[[SHEET]]\nrule',
  );
});

test("saved values", () => {
  assert.equal(asGrammarMark("ok"), "ok");
  assert.equal(asGrammarMark("fix"), "fix");
  assert.equal(asGrammarMark("bad"), null);
  assert.equal(asGrammarMark(null), null);
});

test("every line shows a badge once its reply has started", () => {
  assert.equal(shownMark("ok", "I go there", "en", false), "ok");
  assert.equal(shownMark("fix", "I goes there", "en", false), "fix");
  // Waiting for Uzyra's reply: no badge yet, unless the mark is already known.
  assert.equal(shownMark(null, "I go there", "en", true), null);
  assert.equal(shownMark("ok", "I go there", "en", true), "ok");
  // No mark from Uzyra: Arabic or mixed lines are shown in the language being learned…
  assert.equal(shownMark(null, "إيه، كيف ممكن أحكي.", "en", false), "say");
  assert.equal(shownMark(undefined, "I want أروح to the gym", "de", false), "say");
  // …and a line in that language is checked by the panel.
  assert.equal(shownMark(null, "Ich gehe heute", "de", false), "check");
  assert.equal(shownMark(null, "   ", "en", false), null);
  // Someone learning Arabic is judged in Arabic, never asked to say it in another language.
  assert.equal(shownMark(null, "أنا بروح", "ar", false), "check");
});

test("Arabic is found in any of its forms", () => {
  assert.ok(hasArabic("مرحبا"));
  assert.ok(hasArabic("I said \uFEFB"));
  assert.ok(!hasArabic("Hello, wie geht's?"));
});

test("the panel's answer becomes the mark", () => {
  assert.equal(verdictOf("I have worked there."), "fix");
  assert.equal(verdictOf(null), "ok");
});
