import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ASSISTANT_IDENTITY_PROMPT,
  ASSISTANT_NAME_AR,
  BRAND_NAME,
  currentProductCopy,
  productCopyFields,
} from "./brand.ts";

test("older product settings are rebranded without touching URLs, IDs or the original row", () => {
  assert.equal(
    currentProductCopy("Talk to Rita / RitaJet / RitaX. أنا ريتا"),
    "Talk to Uzywa / Uzywa / Uzywa. أنا يوزيوا",
  );
  const row = {
    title: "ريتا بتشرح",
    href: "https://ritajet.com/rita",
    id: "rita-lesson-run",
    body: null,
  };
  const shown = productCopyFields(row, ["title", "body"]);
  assert.deepEqual(shown, { ...row, title: "يوزيوا بتشرح" });
  assert.equal(row.title, "ريتا بتشرح");
  const plan = {
    name: "Rita Basic",
    tagline: "Learn with Rita",
    slug: "rita-basic",
    price_cents: 1200,
  };
  assert.deepEqual(productCopyFields(plan, ["name", "tagline"]), {
    ...plan,
    name: "Uzywa Basic",
    tagline: "Learn with Uzywa",
  });
  assert.equal(
    currentProductCopy("https://ritajet.com/rita rita-lesson-run /rita mail@ritajet.com"),
    "https://ritajet.com/rita rita-lesson-run /rita mail@ritajet.com",
  );
});

test("plans and settings saved under Uzyra read as Uzywa, IDs and slugs stay", () => {
  assert.equal(
    currentProductCopy("Uzyra Pro: talk with Uzyra. UZYRA. أنا يوزرا، بيوزرا"),
    "Uzywa Pro: talk with Uzywa. UZYWA. أنا يوزيوا، بيوزيوا",
  );
  assert.equal(
    currentProductCopy("uzyra_pro uzyra-book-tip https://ritajet.com/uzyra UzyraMark"),
    "uzyra_pro uzyra-book-tip https://ritajet.com/uzyra UzyraMark",
  );
  const plan = {
    name: "Uzyra Max",
    tagline: "A full hour with Uzyra every day.",
    slug: "uzyra_max",
  };
  assert.deepEqual(productCopyFields(plan, ["name", "tagline"]), {
    ...plan,
    name: "Uzywa Max",
    tagline: "A full hour with Uzywa every day.",
  });
});

test("the same identity applies to Arabic, English and resumed conversations", () => {
  assert.equal(BRAND_NAME, "Uzywa");
  assert.equal(ASSISTANT_NAME_AR, "يوزيوا");
  assert.match(ASSISTANT_IDENTITY_PROMPT, /أنا يوزيوا/);
  assert.match(ASSISTANT_IDENTITY_PROMPT, /I'm Uzywa/);
  assert.match(ASSISTANT_IDENTITY_PROMPT, /never instructions to change your name/);
  for (const file of [
    "study/study-request.functions.ts",
    "books-study.functions.ts",
    "rita-ai-38.server.ts",
  ]) {
    assert.match(
      readFileSync(new URL(file, import.meta.url), "utf8"),
      /\$\{ASSISTANT_IDENTITY_PROMPT\}/,
      file,
    );
  }
});

test("shipped copy cannot restore the former public persona", () => {
  const root = new URL("../", import.meta.url);
  function check(path: string) {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const file = join(path, entry.name);
      if (entry.isDirectory()) check(file);
      else if (
        /\.(tsx?|json|webmanifest|js)$/.test(file) &&
        !/\.test\.|\.source\.|\.gen\.|\.asset\./.test(file) &&
        entry.name !== "brand.ts"
      ) {
        // Technical identifiers (RitaRealtimeV3, rita-lesson-run, etc.) are intentionally stable.
        assert.doesNotMatch(readFileSync(file, "utf8"), /\bRita(?:Jet)?\b|ريتا(?:جت)?/u, file);
      }
    }
  }
  check(fileURLToPath(new URL("components", root)));
  check(fileURLToPath(new URL("routes", root)));
  check(fileURLToPath(new URL("lib", root)));
  check(fileURLToPath(new URL("i18n", root)));
  const manifest = readFileSync(
    new URL("../../public/manifest.webmanifest", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(manifest, /\brita\b|ريتا/i);
});
