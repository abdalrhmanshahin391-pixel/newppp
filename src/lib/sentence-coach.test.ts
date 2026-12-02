import assert from "node:assert/strict";
import test from "node:test";
import { coachKey, coachLanguageName, coachPrompt, readCoachAnswer } from "./sentence-coach.ts";

test("the first answer asks for the correction, later ones only for the style", () => {
  assert.match(coachPrompt("casual", true, "ar", "fix"), /corrected sentence/);
  assert.match(coachPrompt("casual", true, "ar", "fix"), /Jordanian Arabic/);
  assert.match(coachPrompt("casual", true, "en", "ok"), /judged correct/);
  assert.match(coachPrompt("slang", false, "ar", "fix"), /"corrected" and "why" to null/);
  assert.match(coachPrompt("professional", false, "ar", null), /professional and polite/);
});

test("an Arabic line is said in the language being learned, never corrected", () => {
  const prompt = coachPrompt("casual", true, "ar", "say", "de");
  assert.match(prompt, /A learner of German said the line below in Arabic/);
  assert.match(prompt, /said fully in German/);
  assert.match(prompt, /"corrected" and "why" to null/);
  assert.match(coachPrompt("slang", false, "ar", "say", null), /fully in English/);
});

test("the sentence is judged in the language being learned, and an unfinished one is finished", () => {
  assert.match(coachPrompt("casual", true, "ar", null, "en"), /in English, the language they are/);
  assert.match(coachPrompt("casual", true, "ar", "fix", "en"), /stops before it is finished/);
  assert.equal(coachLanguageName("de"), "German");
  assert.equal(coachLanguageName(null), null);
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
  assert.notEqual(coachKey("m1", "slang", "en", "Hi"), coachKey("m1", "slang", "de", "Hi"));
  assert.equal(readCoachAnswer('{"version":"مرحبا"}', "en"), null);
});
