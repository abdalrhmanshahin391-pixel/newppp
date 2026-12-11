// Which parts of the live home page cost the frames (see perf-probe.mjs for the overall probe).
// - scrolls the page with one thing switched off at a time (JavaScript animations, canvases, CSS
//   animations, filters, shadows, will-change, or one section hidden) and compares frame times,
//   overall and per section; Chromium as a phone with its processor slowed 4x, WebKit as an iPhone
// - composited layers at five scroll positions (Chromium)
// - which fonts load, and which elements use each
// - the code behind the busiest JavaScript functions, at rest and while scrolling
// Read-only: it only opens pages.
// Run: PLAYWRIGHT_MODULE=... PROBE_URL=https://ritajet.com node scripts/perf-attribution.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { frameStats, measureFrames, probeInit, profileSummary } from "./perf-probe-lib.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = (process.env.PROBE_URL || "https://ritajet.com").replace(/\/$/, "");
const out = resolve(process.cwd(), "output/perf-probe");
await mkdir(out, { recursive: true });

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
const STOP_JS_LOOPS = "window.requestAnimationFrame = function () { return 0; };";
const SWITCHES = [
  ["as is", {}],
  ["JavaScript animations stopped", { script: STOP_JS_LOOPS }],
  ["no canvases", { css: "canvas{display:none!important}" }],
  [
    "CSS animations paused",
    {
      css: "*,*::before,*::after{animation-play-state:paused!important;transition:none!important}",
    },
  ],
  [
    "no filters",
    {
      css: "*,*::before,*::after{filter:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}",
    },
  ],
  [
    "no shadows",
    { css: "*,*::before,*::after{box-shadow:none!important;text-shadow:none!important}" },
  ],
  ["no will-change", { css: "*,*::before,*::after{will-change:auto!important}" }],
  ...SECTIONS.slice(1, -1).map(([label, selector]) => [
    "without " + label,
    { css: `${selector}{display:none!important}` },
  ]),
  ["as is (again)", {}],
];
const ENGINES = [
  { name: "phone-chromium-cpu4x", engine: "chromium", device: "Pixel 7", cpu: 4 },
  { name: "iphone-webkit", engine: "webkit", device: "iPhone 13" },
];

async function open(browser, run) {
  const context = await browser.newContext({ ...pw.devices[run.device] });
  await context.addInitScript(probeInit, "");
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 200)));
  let cdp = null;
  if (run.engine === "chromium") {
    cdp = await context.newCDPSession(page);
    if (run.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: run.cpu });
  }
  await page.goto(BASE + "/", { waitUntil: "load", timeout: 90_000 });
  await page.waitForTimeout(4000);
  return { context, page, cdp, errors };
}

const report = { base: BASE, at: new Date().toISOString(), engines: {} };

const engines = process.env.PROBE_ENGINES?.split(",");
const switches = SWITCHES.slice(0, Number(process.env.PROBE_SWITCHES) || SWITCHES.length);
for (const run of ENGINES.filter((e) => !engines || engines.includes(e.name))) {
  const browser = await pw[run.engine].launch({
    headless: true,
    executablePath: run.engine === "chromium" ? process.env.CHROME_PATH || undefined : undefined,
    args:
      run.engine === "chromium" ? ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : [],
  });
  const result = { switches: {} };

  // 1. Frame times with one thing switched off at a time.
  for (const [label, change] of switches) {
    const { context, page, errors } = await open(browser, run);
    await page.evaluate(() => window.scrollTo(0, 0));
    if (change.css) await page.addStyleTag({ content: change.css });
    if (change.script) await page.evaluate(change.script);
    await page.waitForTimeout(800);
    const still = await measureFrames(page, 3000, 0);
    const scroll = await measureFrames(page, 14000, 1.2, SECTIONS);
    result.switches[label] = {
      atRest: frameStats(still.deltas),
      scrolling: frameStats(scroll.deltas),
      sections: scroll.sections,
      errors,
    };
    console.log(
      `${run.name} | ${label.padEnd(32)} | rest ${JSON.stringify(frameStats(still.deltas))}\n${" ".repeat(run.name.length)} | ${"".padEnd(32)} | scroll ${JSON.stringify(frameStats(scroll.deltas))}`,
    );
    await context.close();
  }

  // 2. Composited layers, fonts and the busiest functions (Chromium has the tools for these).
  const { context, page, cdp } = await open(browser, run);
  result.fonts = await page.evaluate(() => {
    const loaded = [...document.fonts]
      .filter((f) => f.status === "loaded")
      .map((f) => `${f.family} ${f.weight} ${f.style}`);
    const users = {};
    for (const el of document.querySelectorAll("body *")) {
      const text = [...el.childNodes].find((n) => n.nodeType === 3 && n.data.trim());
      if (!text) continue;
      const stack = getComputedStyle(el)
        .fontFamily.split(",")
        .map((x) => x.trim().replace(/^["']|["']$/g, ""));
      const family = stack.find((f) => f !== "Uzyra Arabic") || stack[0];
      const u = (users[family] ||= { elements: 0, samples: [] });
      u.elements++;
      if (u.samples.length < 4) {
        const cls = typeof el.className === "string" ? el.className.split(" ")[0] : "";
        u.samples.push(
          `${el.tagName.toLowerCase()}${cls ? "." + cls : ""} «${text.data.trim().slice(0, 30)}»`,
        );
      }
    }
    return { loaded, users };
  });
  console.log(`${run.name} fonts`, JSON.stringify(result.fonts, null, 1));

  if (cdp) {
    // Layers
    await cdp.send("DOM.getDocument", { depth: 0 });
    let layers = [];
    cdp.on("LayerTree.layerTreeDidChange", (e) => {
      if (e.layers) layers = e.layers;
    });
    await cdp.send("LayerTree.enable");
    const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    result.layers = [];
    for (const share of [0, 0.25, 0.5, 0.75, 1]) {
      await page.evaluate(
        (y) => window.scrollTo({ top: y, behavior: "instant" }),
        Math.round(max * share),
      );
      await page.waitForTimeout(900);
      const drawing = layers.filter((l) => l.drawsContent && !l.invisible);
      const big = [...drawing].sort((a, b) => b.width * b.height - a.width * a.height).slice(0, 6);
      const named = [];
      for (const l of big) {
        let name = "";
        if (l.backendNodeId) {
          try {
            const { node } = await cdp.send("DOM.describeNode", { backendNodeId: l.backendNodeId });
            const attrs = node.attributes || [];
            const ci = attrs.indexOf("class");
            name =
              node.nodeName.toLowerCase() +
              (ci >= 0
                ? "." +
                  String(attrs[ci + 1])
                    .split(" ")
                    .slice(0, 2)
                    .join(".")
                : "");
          } catch (_) {}
        }
        named.push(`${name || "(layer)"} ${Math.round(l.width)}x${Math.round(l.height)}`);
      }
      const area = drawing.reduce((a, l) => a + l.width * l.height, 0);
      result.layers.push({
        at: Math.round(share * 100) + "%",
        layers: layers.length,
        drawing: drawing.length,
        drawnAreaScreens: Math.round((area / (412 * 915)) * 10) / 10,
        largest: named,
      });
    }
    await cdp.send("LayerTree.disable");
    console.log(`${run.name} layers`, JSON.stringify(result.layers, null, 1));

    // Busiest functions at rest and while scrolling, with the code around them.
    const snippets = new Map();
    const code = async (file, line, col) => {
      if (!snippets.has(file)) {
        try {
          snippets.set(file, (await (await fetch(BASE + file)).text()).split("\n"));
        } catch (_) {
          snippets.set(file, []);
        }
      }
      const text = snippets.get(file)[line - 1] || "";
      return text.slice(Math.max(0, col - 1), col - 1 + 260);
    };
    result.functions = {};
    for (const [label, scroll] of [
      ["at rest", 0],
      ["scrolling", 1.2],
    ]) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      await page.waitForTimeout(800);
      await cdp.send("Profiler.enable");
      await cdp.send("Profiler.setSamplingInterval", { interval: 250 });
      await cdp.send("Profiler.start");
      await measureFrames(page, scroll ? 14000 : 5000, scroll);
      const { profile } = await cdp.send("Profiler.stop");
      const summary = profileSummary(profile);
      const rows = [];
      for (const [key, ms] of summary.topFunctions) {
        const m = key.match(/^(\S+) (\/assets\/[^:]+):(\d+):(\d+)$/);
        rows.push({ ms, key, code: m ? await code(m[2], Number(m[3]), Number(m[4])) : undefined });
      }
      result.functions[label] = rows.slice(0, 14);
      console.log(`${run.name} busiest functions ${label}:`);
      for (const r of result.functions[label])
        console.log(
          `  ${String(r.ms).padStart(5)} ms  ${r.key}${r.code ? "\n           " + r.code : ""}`,
        );
    }
  }
  await context.close();
  await browser.close();
  report.engines[run.name] = result;
}

await writeFile(resolve(out, "attribution.json"), JSON.stringify(report, null, 2));
console.log("\n===== ATTRIBUTION JSON =====");
console.log(JSON.stringify(report));
