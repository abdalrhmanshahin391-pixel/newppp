import assert from "node:assert/strict";
import test from "node:test";
import {
  PAGE_TRANSLATION_COST,
  PAGE_TRANSLATION_MAX_CHARS,
  pageTextForTranslation,
  pageTranslationProblem,
  readArabicBlocks,
  translationKey,
} from "./book-page-translation.ts";

test("a whole page costs ten requests", () => {
  assert.equal(PAGE_TRANSLATION_COST, 10);
});

test("the page's text is joined and capped before it is sent", () => {
  assert.equal(
    pageTextForTranslation("Occupy thy-\nself  with\n\n\n\nfew things"),
    "Occupy thyself with\n\nfew things",
  );
  assert.equal(pageTextForTranslation("x".repeat(20000)).length, PAGE_TRANSLATION_MAX_CHARS);
});

test("pages with no words, or already Arabic, are not translated", () => {
  assert.match(pageTranslationProblem("12  ") ?? "", /نص/);
  assert.match(
    pageTranslationProblem("الكلب الكبير كان يصطاد في الليل والقرية نايمة") ?? "",
    /بالعربي/,
  );
  assert.equal(
    pageTranslationProblem("Occupy thyself with few things, says the philosopher."),
    null,
  );
});

test("the answer becomes blocks: JSON first, plain paragraphs otherwise", () => {
  assert.deepEqual(
    readArabicBlocks(
      '{"blocks":[{"kind":"heading","text":"الكتاب الرابع"},{"kind":"paragraph","text":" اشغل نفسك بالقليل "},{"kind":"odd","text":"نص"},{"kind":"quote","text":""}]}',
    ),
    [
      { kind: "heading", text: "الكتاب الرابع" },
      { kind: "paragraph", text: "اشغل نفسك بالقليل" },
      { kind: "paragraph", text: "نص" },
    ],
  );
  assert.deepEqual(readArabicBlocks("الفقرة الأولى\nتكملتها\n\nالفقرة الثانية"), [
    { kind: "paragraph", text: "الفقرة الأولى تكملتها" },
    { kind: "paragraph", text: "الفقرة الثانية" },
  ]);
  assert.deepEqual(readArabicBlocks('{"blocks": [ broken'), []);
});

test("each translated page has its own place on the device", () => {
  assert.equal(translationKey("b1", 24), "uzyra-page-ar:b1:24");
});
