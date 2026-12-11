// Which CSS animations run while the live home page scrolls, and what they cost (see
// perf-attribution.mjs, which found that pausing CSS animations makes scrolling smooth).
// - a census of every animation and transition seen during a scroll: name, how many at once,
//   what they animate, where, and whether they repeat forever
// - frame times with endless animations paused, with one-off animations skipped to their end,
//   and with both
// - the reasons Chromium gives for its largest composited layers
// Chromium as a phone with its processor slowed 4x, WebKit as an iPhone. Read-only.
// Run: PLAYWRIGHT_MODULE=... PROBE_URL=https://ritajet.com node scripts/perf-animations.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { frameStats, measureFrames, probeInit } from "./perf-probe-lib.mjs";

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = (process.env.PROBE_URL || "https://ritajet.com").replace(/\/$/, "");
const out = resolve(process.cwd(), "output/perf-probe");
await mkdir(out, { recursive: true });

const SECTIONS = [
  ["header", "header"],
  ["hero", ".uz-ultra"],
  ["intro card", ".uz-intro"],
  ["statement", ".uz-fx-statement"],
  ["features", ".uz-fx-features"],
  ["library", ".uz-lib"],
  ["how it works", ".uz-hood"],
  ["Emith", ".uz-emith"],
  ["footer", ".uz-footer"],
];

// Started in the page before the scroll: keeps acting on animations as they appear.
const CONTROLS = {
  "as is": null,
  "endless animations paused": "endless",
  "one-off animations skipped to their end": "oneoff",
  both: "both",
};
function control(mode) {
  const P = window.__probe;
  const tick = () => {
    for (const a of document.getAnimations()) {
      let endless = false;
      try {
        endless = a.effect.getComputedTiming().iterations === Infinity;
      } catch (_) {}
      if (endless && (mode === "endless" || mode === "both")) {
        if (a.playState === "running") a.pause();
      } else if (!endless && (mode === "oneoff" || mode === "both")) {
        try {
          if (a.playState !== "finished") a.finish();
        } catch (_) {}
      }
    }
    P._raf(tick);
  };
  P._raf(tick);
}

function census(sections) {
  const P = window.__probe;
  const seen = new Map();
  const ids = new WeakMap();
  let next = 1;
  const describe = (el) => {
    if (!el || !el.tagName) return "?";
    const cls = typeof el.className === "string" ? el.className.split(" ").filter(Boolean)[0] : "";
    return el.tagName.toLowerCase() + (cls ? "." + cls : "");
  };
  const where = (el) => {
    for (const [label, selector] of sections)
      if (el && el.closest && el.closest(selector)) return label;
    return "other";
  };
  const sample = () => {
    const now = {};
    for (const a of document.getAnimations()) {
      const el = a.effect && a.effect.target;
      const pseudo = a.effect && a.effect.pseudoElement ? a.effect.pseudoElement : "";
      const name =
        a.animationName ||
        (a.transitionProperty ? "transition:" + a.transitionProperty : a.constructor.name);
      let props = [];
      try {
        props = [
          ...new Set(
            a.effect
              .getKeyframes()
              .flatMap((k) =>
                Object.keys(k).filter(
                  (x) => !["offset", "easing", "composite", "computedOffset"].includes(x),
                ),
              ),
          ),
        ];
      } catch (_) {}
      let endless = false;
      try {
        endless = a.effect.getComputedTiming().iterations === Infinity;
      } catch (_) {}
      const key = name;
      const row = seen.get(key) || {
        name,
        props: props.join(","),
        endless,
        maxAtOnce: 0,
        targets: new Set(),
        sections: new Set(),
        states: new Set(),
        example: "",
      };
      if (!ids.has(el)) ids.set(el, next++);
      row.targets.add(ids.get(el) + pseudo);
      row.sections.add(where(el));
      row.states.add(a.playState);
      if (!row.example) row.example = describe(el) + pseudo;
      seen.set(key, row);
      if (a.playState === "running") now[key] = (now[key] || 0) + 1;
    }
    for (const [k, n] of Object.entries(now))
      seen.get(k).maxAtOnce = Math.max(seen.get(k).maxAtOnce, n);
  };
  const timer = setInterval(sample, 200);
  P.stopCensus = () => {
    clearInterval(timer);
    sample();
    return [...seen.values()]
      .map((r) => ({
        ...r,
        targets: r.targets.size,
        sections: [...r.sections].join(","),
        states: [...r.states].join(","),
      }))
      .sort((a, b) => b.maxAtOnce - a.maxAtOnce || b.targets - a.targets);
  };
}

const ENGINES_ALL = [
  { name: "phone-chromium-cpu4x", engine: "chromium", device: "Pixel 7", cpu: 4 },
  { name: "iphone-webkit", engine: "webkit", device: "iPhone 13" },
];

async function open(browser, run) {
  const context = await browser.newContext({ ...pw.devices[run.device] });
  await context.addInitScript(probeInit, "");
  const page = await context.newPage();
  let cdp = null;
  if (run.engine === "chromium") {
    cdp = await context.newCDPSession(page);
    if (run.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: run.cpu });
  }
  await page.goto(BASE + "/", { waitUntil: "load", timeout: 90_000 });
  await page.waitForTimeout(4000);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(600);
  return { context, page, cdp };
}

const report = { base: BASE, at: new Date().toISOString(), engines: {} };
const ENGINES = ENGINES_ALL.filter(
  (e) => !process.env.PROBE_ENGINES || process.env.PROBE_ENGINES.split(",").includes(e.name),
);
for (const run of ENGINES) {
  const browser = await pw[run.engine].launch({
    headless: true,
    executablePath: run.engine === "chromium" ? process.env.CHROME_PATH || undefined : undefined,
    args:
      run.engine === "chromium" ? ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : [],
  });
  const result = { census: null, controls: {}, layers: null };

  // 1. Census during a scroll.
  {
    const { context, page } = await open(browser, run);
    await page.evaluate(census, SECTIONS);
    await measureFrames(page, 14000, 1.2);
    result.census = await page.evaluate(() => window.__probe.stopCensus());
    console.log(
      `\n${run.name}: animations seen while scrolling (name | at once | elements | animates | endless | sections | states | example)`,
    );
    for (const r of result.census)
      console.log(
        `  ${r.name.slice(0, 34).padEnd(34)} | ${String(r.maxAtOnce).padStart(3)} | ${String(r.targets).padStart(4)} | ${r.props.slice(0, 40).padEnd(40)} | ${r.endless ? "endless" : "once   "} | ${r.sections} | ${r.states} | ${r.example}`,
      );
    await context.close();
  }

  // 2. Frame times with the controls.
  for (const [label, mode] of Object.entries(CONTROLS)) {
    const { context, page } = await open(browser, run);
    if (mode) await page.evaluate(control, mode);
    await page.waitForTimeout(300);
    const scroll = await measureFrames(page, 14000, 1.2, SECTIONS);
    const stats = frameStats(scroll.deltas);
    result.controls[label] = { scrolling: stats, sections: scroll.sections };
    console.log(`${run.name} | ${label.padEnd(42)} | ${JSON.stringify(stats)}`);
    console.log(
      `   per section: ${Object.entries(scroll.sections)
        .map(([k, v]) => `${k} ${v.fps}fps ${v.over25ms}`)
        .join(" | ")}`,
    );
    await context.close();
  }

  // 3. Why the largest layers are layers (Chromium).
  if (run.engine === "chromium") {
    const { context, page, cdp } = await open(browser, run);
    await cdp.send("DOM.getDocument", { depth: 0 });
    let layers = [];
    cdp.on("LayerTree.layerTreeDidChange", (e) => {
      if (e.layers) layers = e.layers;
    });
    await cdp.send("LayerTree.enable");
    const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    result.layers = [];
    for (const share of [0, 0.5, 1]) {
      await page.evaluate(
        (y) => window.scrollTo({ top: y, behavior: "instant" }),
        Math.round(max * share),
      );
      await page.waitForTimeout(1200);
      const big = layers
        .filter((l) => l.drawsContent && !l.invisible)
        .sort((a, b) => b.width * b.height - a.width * a.height)
        .slice(0, 8);
      const rows = [];
      for (const l of big) {
        let name = "(layer)";
        if (l.backendNodeId) {
          try {
            const { node } = await cdp.send("DOM.describeNode", { backendNodeId: l.backendNodeId });
            const attrs = node.attributes || [];
            const ci = attrs.indexOf("class");
            name =
              node.nodeName.toLowerCase() +
              (ci >= 0 ? "." + String(attrs[ci + 1]).split(" ")[0] : "");
          } catch (_) {}
        }
        let reasons = [];
        try {
          const r = await cdp.send("LayerTree.compositingReasons", { layerId: l.layerId });
          reasons = r.compositingReasonIds || r.compositingReasons || [];
        } catch (_) {}
        rows.push(`${name} ${Math.round(l.width)}x${Math.round(l.height)} [${reasons.join(", ")}]`);
      }
      result.layers.push({
        at: Math.round(share * 100) + "%",
        total: layers.length,
        largest: rows,
      });
      console.log(`${run.name} layers at ${Math.round(share * 100)}% (${layers.length} in all):`);
      for (const r of rows) console.log("   " + r);
    }
    await context.close();
  }
  await browser.close();
  report.engines[run.name] = result;
}
await writeFile(resolve(out, "animations.json"), JSON.stringify(report, null, 2));
console.log("\n===== ANIMATIONS JSON =====");
console.log(JSON.stringify(report));
