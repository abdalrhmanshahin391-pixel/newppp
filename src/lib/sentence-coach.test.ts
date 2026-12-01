import assert from "node:assert/strict";
import test from "node:test";
import { coachKey, coachPrompt, readCoachAnswer } from "./sentence-coach.ts";

test("the first answer asks for the correction, later ones only for the style", () => {
  assert.match(coachPrompt("casual", true, "ar", "fix"), /corrected sentence/);
  assert.match(coachPrompt("casual", true, "ar", "fix"), /Jordanian Arabic/);
  assert.match(coachPrompt("casual", true, "en", "ok"), /judged correct/);
  assert.match(coachPrompt("slang", false, "ar", "fix"), /"corrected" and "why" to null/);
  assert.match(coachPrompt("professional", false, "ar", null), /professional and polite/);
});

test("the answer is read and checked", () => {
  assert.deepEqual(
    readCoachAnswer(
      '{"corrected":"I have worked here for two years.","why":"لأنه بلش بالماضي.","version":"I\'ve been working here for two years.","note":"مع صحابك"}',
    ),
    {
      corrected: "I have worked here for two years.",
      why: "لأنه بلش بالماضي.",
      version: "I've been working here for two years.",
      note: "مع صحابك",
    },
  );
  // No correction: no reason either; no version: not usable.
  assert.deepEqual(
    readCoachAnswer('{"corrected":null,"why":"x","version":" Hi there ","note":3}'),
    {
      corrected: null,
      why: null,
      version: "Hi there",
      note: "",
    },
  );
  assert.equal(readCoachAnswer('{"corrected":"x","version":""}'), null);
  assert.equal(readCoachAnswer("not json"), null);
  assert.equal(readCoachAnswer('{"version": broken'), null);
});

test("each answer has its own place on the device", () => {
  assert.equal(coachKey("m1", "slang"), "uzyra-coach:m1:slang");
});
