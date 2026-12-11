// Tries fixes for the home page's letter-by-letter text on the live site before they are made
// (see perf-animations.mjs, which found ~280 letter fades and ~115 typed letters running at once
// while the page scrolls). Each fix is injected as CSS and the scroll is timed, overall and per
// section. Chromium as a phone with its processor slowed 4x, WebKit as an iPhone. Read-only.
// Run: PLAYWRIGHT_MODULE=... PROBE_URL=https://ritajet.com node scripts/perf-letters.mjs
import { frameStats, measureFrames, probeInit } from "./perf-probe-lib.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = (process.env.PROBE_URL || "https://ritajet.com").replace(/\/$/, "");
const SECTIONS = [
  ["hero", ".uz-ultra"],
  ["intro card", ".uz-intro"],
  ["statement", ".uz-fx-statement"],
  ["features", ".uz-fx-features"],
  ["library", ".uz-lib"],
  ["how it works", ".uz-hood"],
  ["Emith", ".uz-emith"],
  ["footer", ".uz-footer"],
];
// Letter fades by colour: the same fade, but colour is drawn by the page, not by a GPU layer.
const COLOUR =
  ".uz-ag-letter{opacity:1!important;color:transparent;transition-property:color!important}" +
  "[data-shown] .uz-ag-letter{color:inherit}";
// Typed headings shown at once (to see what the typing itself costs).
const TYPED_AT_ONCE =
  "[data-typing] .uz-ag-ch{transition:none!important}[data-typing] .uz-ag-ch::after{animation:none!important}";
// The two blocks that grow with the scroll (their scale is written on every scroll frame).
const NO_GROW =
  ".library-screen{transform:none!important;will-change:auto!important}" +
  ".uz-intro-card{transform:none!important;will-change:auto!important}";
const GROW_VARIANTS = [
  ["letters by colour", COLOUR],
  [
    "+ no library grow",
    COLOUR + ".library-screen{transform:none!important;will-change:auto!important}",
  ],
  [
    "+ no intro card grow",
    COLOUR + ".uz-intro-card{transform:none!important;will-change:auto!important}",
  ],
  ["+ neither grows", COLOUR + NO_GROW],
  ["letters by colour (again)", COLOUR],
];
const LETTER_VARIANTS = [
  ["as is", ""],
  ["letter fades by colour", COLOUR],
  ["typed headings at once", TYPED_AT_ONCE],
  ["both", COLOUR + TYPED_AT_ONCE],
  ["as is (again)", ""],
];
const VARIANTS = process.env.PROBE_SET === "grow" ? GROW_VARIANTS : LETTER_VARIANTS;
const ENGINES_ALL = [
  { name: "phone-chromium-cpu4x", engine: "chromium", device: "Pixel 7", cpu: 4 },
  { name: "iphone-webkit", engine: "webkit", device: "iPhone 13" },
];
const ENGINES = ENGINES_ALL.filter(
  (e) => !process.env.PROBE_ENGINES || process.env.PROBE_ENGINES.split(",").includes(e.name),
);

for (const run of ENGINES) {
  const browser = await pw[run.engine].launch({
    headless: true,
    args:
      run.engine === "chromium" ? ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : [],
  });
  for (const [label, css] of VARIANTS) {
    const context = await browser.newContext({ ...pw.devices[run.device] });
    await context.addInitScript(probeInit, "");
    const page = await context.newPage();
    if (run.engine === "chromium") {
      const cdp = await context.newCDPSession(page);
      if (run.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: run.cpu });
    }
    await page.goto(BASE + "/", { waitUntil: "load", timeout: 90_000 });
    if (css) await page.addStyleTag({ content: css });
    await page.waitForTimeout(4000);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(600);
    const scroll = await measureFrames(page, 14000, 1.2, SECTIONS);
    const layers = await page.evaluate(
      () => document.getAnimations().filter((a) => a.playState === "running").length,
    );
    console.log(
      `${run.name} | ${label.padEnd(26)} | ${JSON.stringify(frameStats(scroll.deltas))} | still running at the end: ${layers}`,
    );
    console.log(
      `   per section: ${Object.entries(scroll.sections)
        .map(([k, v]) => `${k} ${v.fps}fps ${v.over25ms}`)
        .join(" | ")}`,
    );
    await context.close();
  }
  await browser.close();
}
