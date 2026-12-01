import assert from "node:assert/strict";
import test from "node:test";
import { asGrammarMark, readGrammarMark } from "./rita-grammar-mark.ts";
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
