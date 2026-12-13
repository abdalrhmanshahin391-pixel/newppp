import assert from "node:assert/strict";
import test from "node:test";
import { helperSkeleton, textRequest, tidyHelperAnswer } from "./study-text-prompt.ts";

test("the code picks each quick helper's shape from the selection", () => {
  const long = helperSkeleton(
    "gist",
    "sentence",
    "Ich heiße Sara und ich komme aus Jordanien.",
    false,
  );
  assert.match(long, /\| الكلمات \| المعنى \|/);
  const short = helperSkeleton("gist", "phrase", "Woher kommst du?", false);
  assert.doesNotMatch(short, /\|/);
  assert.doesNotMatch(helperSkeleton("gist", "rule", "مع الأصدقاء نستعمل du", false), /\|/);
  assert.match(helperSkeleton("make_mine", "phrase", "Woher kommst du?", false), /the question/);
  assert.doesNotMatch(
    helperSkeleton("make_mine", "sentence", "Ich heiße Sara.", false),
    /the question/,
  );
  assert.equal(helperSkeleton("explain", "sentence", "x", false), "");
  const request = textRequest({
    action: "real_use",
    language: "automatic",
    quote: "heiße",
    context: "C",
    kind: "word",
  });
  assert.match(
    request.messages[1].content,
    /ANSWER SKELETON:\n.*\n\[\[SHEET\]\]\n\| مين \| الجملة \| المعنى \|/,
  );
  assert.doesNotMatch(
    textRequest({ action: "explain", language: "automatic", quote: "x", context: "C" }).messages[1]
      .content,
    /SKELETON/,
  );
});

test("a quick helper's table always has its head and clean sentence cells", () => {
  const summary = tidyHelperAnswer(
    "summarize_section",
    "هاد القسم بعلّمك Sie.  \n[[SHEET]]\n\n- نقطة\n| Guten Tag, Frau Kraft. — | مرحبا |\n| Herr Müller | السيد مولر |",
    false,
  );
  assert.equal(
    summary,
    "هاد القسم بعلّمك Sie.\n[[SHEET]]\n- نقطة\n| الجملة | المعنى |\n| Guten Tag, Frau Kraft. | مرحبا |",
  );
  const dialogue = tidyHelperAnswer(
    "real_use",
    "بتنقال لما...\n[[SHEET]]\n| مين | الجملة | المعنى |\n|---|---|---|\n| لينا | Wie heißt du? — شو اسمك؟ | شو اسمك؟ |",
    false,
  );
  assert.equal(
    dialogue,
    "بتنقال لما...\n[[SHEET]]\n| مين | الجملة | المعنى |\n| لينا | Wie heißt du? | شو اسمك؟ |",
  );
  assert.equal(tidyHelperAnswer("explain", "a\n\nb", false), "a\nb");
});
