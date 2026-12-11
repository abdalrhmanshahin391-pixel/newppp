// Speed probe for the live site: what a visitor's browser does on real pages.
// - load: timeline (first byte, first paint, largest paint, load), bytes by kind, largest files
// - main thread: busy time and long tasks, work by kind (script, style, layout, paint), and the
//   JavaScript functions that use the most time (Chromium only)
// - frames: how evenly frames arrive while the page sits still and while it scrolls
// - errors on the page
// Chromium runs as a phone with its processor slowed 4x and as a laptop; WebKit (Safari's engine)
// runs as an iPhone. A second phone run leaves out the page's "always move" style watcher, to see
// what it costs. Nothing is written to the site. GitHub's machines have no graphics card, so WebGL
// is drawn in software here: frame times are worse than on a real device, main-thread work is not.
// Run: PLAYWRIGHT_MODULE=... PROBE_URL=https://ritajet.com node scripts/perf-probe.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = (process.env.PROBE_URL || "https://ritajet.com").replace(/\/$/, "");
const out = resolve(process.cwd(), "output/perf-probe");
await mkdir(out, { recursive: true });

const DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";

const RUNS = [
  {
    name: "phone-chromium-cpu4x",
    engine: "chromium",
    device: "Pixel 7",
    cpu: 4,
    pages: ["/", "/learn", "/pricing"],
    deep: ["/"],
    warm: ["/"],
  },
  {
    name: "phone-chromium-cpu4x-without-motion-watcher",
    engine: "chromium",
    device: "Pixel 7",
    cpu: 4,
    variant: "no-motion-observer",
    pages: ["/"],
    deep: ["/"],
  },
  {
    name: "laptop-chromium",
    engine: "chromium",
    context: {
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
      userAgent: DESKTOP_UA,
    },
    cpu: 1,
    pages: ["/"],
    deep: ["/"],
  },
  {
    name: "iphone-webkit",
    engine: "webkit",
    device: "iPhone 13",
    pages: ["/", "/learn"],
    deep: ["/"],
  },
];

// Runs in the page before any of its own scripts.
function probeInit(variant) {
  const P = (window.__probe = {
    raf: 0,
    mo: 0,
    moMs: 0,
    scans: 0,
    contexts: [],
    longtasks: [],
    lcp: null,
    cls: 0,
    errors: [],
    motionObserverSkipped: false,
  });
  const raf = window.requestAnimationFrame.bind(window);
  P._raf = raf;
  window.requestAnimationFrame = function (cb) {
    P.raf++;
    return raf(cb);
  };
  const MO = window.MutationObserver;
  function Wrapped(cb) {
    const inner = new MO(function (records, observer) {
      const t = performance.now();
      try {
        return cb.call(this, records, observer);
      } finally {
        P.mo++;
        P.moMs += performance.now() - t;
      }
    });
    const observe = inner.observe.bind(inner);
    inner.observe = function (target, options) {
      if (
        variant === "no-motion-observer" &&
        options &&
        options.characterData &&
        options.subtree &&
        target === document.documentElement
      ) {
        P.motionObserverSkipped = true;
        return undefined;
      }
      return observe(target, options);
    };
    return inner;
  }
  Wrapped.prototype = MO.prototype;
  window.MutationObserver = Wrapped;
  // Every full style-sheet scan starts by reading document.styleSheets.
  try {
    const d = Object.getOwnPropertyDescriptor(Document.prototype, "styleSheets");
    if (d && d.get)
      Object.defineProperty(Document.prototype, "styleSheets", {
        configurable: true,
        get() {
          P.scans++;
          return d.get.call(this);
        },
      });
  } catch (_) {}
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = getContext.call(this, type, ...rest);
    if (!this.__probed) {
      this.__probed = 1;
      P.contexts.push(String(type) + (ctx ? "" : " (failed)"));
    }
    return ctx;
  };
  const watch = (type, fn) => {
    try {
      new PerformanceObserver((list) => list.getEntries().forEach(fn)).observe({
        type,
        buffered: true,
      });
    } catch (_) {}
  };
  watch("longtask", (e) => P.longtasks.push([Math.round(e.startTime), Math.round(e.duration)]));
  watch("largest-contentful-paint", (e) => {
    const el = e.element;
    P.lcp = {
      at: Math.round(e.startTime),
      size: e.size,
      url: e.url || "",
      el: el
        ? el.tagName.toLowerCase() + (el.className ? "." + String(el.className).split(" ")[0] : "")
        : "",
    };
  });
  watch("layout-shift", (e) => {
    if (!e.hadRecentInput) P.cls += e.value;
  });
  window.addEventListener("error", (e) => P.errors.push(String(e.message || e)));
  window.addEventListener("unhandledrejection", (e) =>
    P.errors.push("unhandled: " + String((e.reason && e.reason.message) || e.reason)),
  );
}

const pct = (sorted, p) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0;
const r1 = (n) => Math.round(n * 10) / 10;
const kb = (n) => Math.round(n / 102.4) / 10;

function frameStats(deltas) {
  const s = [...deltas].sort((a, b) => a - b);
  const total = deltas.reduce((a, b) => a + b, 0);
  return {
    frames: deltas.length,
    fps: total ? r1((deltas.length * 1000) / total) : 0,
    p50: r1(pct(s, 0.5)),
    p90: r1(pct(s, 0.9)),
    p99: r1(pct(s, 0.99)),
    worst: r1(s.at(-1) ?? 0),
    over25ms: deltas.length
      ? r1((100 * deltas.filter((d) => d > 25).length) / deltas.length) + "%"
      : "0%",
    over50ms: deltas.length
      ? r1((100 * deltas.filter((d) => d > 50).length) / deltas.length) + "%"
      : "0%",
  };
}

async function measureFrames(page, ms, scroll) {
  return page.evaluate(
    ({ ms, scroll }) =>
      new Promise((done) => {
        const P = window.__probe;
        const raf = P._raf;
        const before = {
          raf: P.raf,
          scans: P.scans,
          mo: P.mo,
          moMs: P.moMs,
          lt: P.longtasks.length,
        };
        const deltas = [];
        const start = performance.now();
        let last = 0;
        const bottom = () => document.documentElement.scrollHeight - innerHeight - 2;
        const step = (t) => {
          if (last) {
            deltas.push(t - last);
            if (scroll)
              window.scrollTo({
                top: scrollY + Math.max(1, (t - last) * scroll),
                behavior: "instant",
              });
          }
          last = t;
          const end = t - start >= ms || (scroll && scrollY >= bottom());
          if (!end) raf(step);
          else {
            const secs = (performance.now() - start) / 1000;
            done({
              deltas,
              secs,
              reachedY: Math.round(scrollY),
              pageHeight: document.documentElement.scrollHeight,
              rafPerSecond: Math.round((P.raf - before.raf) / secs),
              styleScansPerSecond: Math.round(((P.scans - before.scans) / secs) * 10) / 10,
              mutationCallbacksPerSecond: Math.round((P.mo - before.mo) / secs),
              mutationMsPerSecond: Math.round(((P.moMs - before.moMs) / secs) * 10) / 10,
              longTasks: P.longtasks.slice(before.lt),
            });
          }
        };
        raf(step);
      }),
    { ms, scroll },
  );
}

// How long one full pass over every CSS rule takes (what the motion watcher does per scan).
async function scanCost(page) {
  return page.evaluate(() => {
    const visit = (list) => {
      let n = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const r = list[i];
        n++;
        try {
          const t = r.media ? r.media.mediaText : r.conditionText || "";
          if (t && t.length < 0) n--;
          if (r.cssRules && r.cssRules.length) n += visit(r.cssRules);
        } catch (_) {}
      }
      return n;
    };
    const sheets = Array.from(document.styleSheets);
    let rules = 0;
    const t0 = performance.now();
    const passes = 10;
    for (let k = 0; k < passes; k++) {
      rules = 0;
      for (const s of sheets) {
        try {
          rules += visit(s.cssRules);
        } catch (_) {}
      }
    }
    return {
      sheets: sheets.length,
      rules,
      msPerScan: Math.round(((performance.now() - t0) / passes) * 100) / 100,
    };
  });
}

async function pageFacts(page) {
  return page.evaluate(() => {
    const P = window.__probe;
    const nav = performance.getEntriesByType("navigation")[0];
    const paint = Object.fromEntries(
      performance.getEntriesByType("paint").map((p) => [p.name, Math.round(p.startTime)]),
    );
    const anims = document.getAnimations ? document.getAnimations() : [];
    const running = anims.filter((a) => a.playState === "running");
    const infinite = running.filter((a) => {
      try {
        return a.effect && a.effect.getTiming().iterations === Infinity;
      } catch (_) {
        return false;
      }
    });
    const inView = [];
    let filters = 0;
    let backdrops = 0;
    for (const el of document.querySelectorAll("body *")) {
      const cs = getComputedStyle(el);
      const f = cs.filter !== "none";
      const b = (cs.backdropFilter || cs.webkitBackdropFilter || "none") !== "none";
      if (!f && !b) continue;
      if (f) filters++;
      if (b) backdrops++;
      const rect = el.getBoundingClientRect();
      if (rect.bottom > 0 && rect.top < innerHeight && rect.width * rect.height > 0)
        inView.push(
          (b ? "backdrop " : "filter ") +
            el.tagName.toLowerCase() +
            (el.className && typeof el.className === "string"
              ? "." + el.className.split(" ").slice(0, 2).join(".")
              : "") +
            " " +
            Math.round(rect.width) +
            "x" +
            Math.round(rect.height),
        );
    }
    const canvases = Array.from(document.querySelectorAll("canvas")).map(
      (c) => c.className + " " + c.width + "x" + c.height,
    );
    return {
      title: document.title,
      firstByte: nav ? Math.round(nav.responseStart) : null,
      htmlDone: nav ? Math.round(nav.responseEnd) : null,
      domContentLoaded: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
      load: nav ? Math.round(nav.loadEventEnd) : null,
      htmlBytes: nav ? nav.transferSize || nav.encodedBodySize : null,
      firstPaint: paint["first-paint"] ?? null,
      firstContentfulPaint: paint["first-contentful-paint"] ?? null,
      largestPaint: P.lcp,
      layoutShift: Math.round(P.cls * 1000) / 1000,
      longTasksSoFar: P.longtasks.length,
      longTaskMsSoFar: P.longtasks.reduce((a, [, d]) => a + d, 0),
      worstLongTasks: [...P.longtasks].sort((a, b) => b[1] - a[1]).slice(0, 6),
      domElements: document.getElementsByTagName("*").length,
      animationsRunning: running.length,
      animationsInfinite: infinite.length,
      filterElements: filters,
      backdropElements: backdrops,
      filtersInView: inView.slice(0, 12),
      canvases,
      contexts: P.contexts,
      motionObserverSkipped: P.motionObserverSkipped,
      errors: P.errors.slice(0, 10),
    };
  });
}

// Main-thread work from a Chromium trace: busy time, long tasks and self time by event name.
function traceSummary(buffer, windowMs) {
  const events = JSON.parse(buffer.toString("utf8")).traceEvents || [];
  const names = new Map();
  for (const e of events)
    if (e.ph === "M" && e.name === "thread_name" && e.args?.name === "CrRendererMain")
      names.set(e.pid + ":" + e.tid, 0);
  for (const e of events) {
    const key = e.pid + ":" + e.tid;
    if (names.has(key) && e.ph === "X") names.set(key, names.get(key) + 1);
  }
  const main = [...names.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!main) return null;
  const xs = events
    .filter((e) => e.ph === "X" && e.pid + ":" + e.tid === main && typeof e.dur === "number")
    .sort((a, b) => a.ts - b.ts || b.dur - a.dur);
  const child = new Map();
  const stack = [];
  let busy = 0;
  const tops = [];
  for (const e of xs) {
    while (stack.length && stack.at(-1).ts + stack.at(-1).dur <= e.ts) stack.pop();
    if (stack.length) child.set(stack.at(-1), (child.get(stack.at(-1)) || 0) + e.dur);
    else {
      busy += e.dur;
      tops.push(e);
    }
    stack.push(e);
  }
  const self = new Map();
  for (const e of xs) {
    const s = Math.max(0, e.dur - (child.get(e) || 0));
    self.set(e.name, (self.get(e.name) || 0) + s);
  }
  const long = tops.filter((e) => e.dur > 50_000);
  return {
    busyPercent: r1((100 * busy) / 1000 / windowMs),
    busyMs: Math.round(busy / 1000),
    longTasks: long.length,
    blockingMs: Math.round(long.reduce((a, e) => a + e.dur - 50_000, 0) / 1000),
    selfMsByKind: [...self.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 16)
      .map(([n, us]) => [n, Math.round(us / 1000)]),
  };
}

// JavaScript functions by own time, from a V8 sampling profile.
function profileSummary(profile) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const selfUs = new Map();
  const deltas = profile.timeDeltas || [];
  for (let i = 0; i < profile.samples.length; i++) {
    const d = deltas[i + 1] ?? deltas[i] ?? 0;
    selfUs.set(profile.samples[i], (selfUs.get(profile.samples[i]) || 0) + d);
  }
  const fns = new Map();
  const files = new Map();
  let total = 0;
  for (const [id, us] of selfUs) {
    const cf = byId.get(id)?.callFrame;
    if (!cf) continue;
    total += us;
    const file = cf.url
      ? cf.url.replace(/^https?:\/\/[^/]+/, "").replace(/\?.*$/, "") || "/ (inline)"
      : "";
    const key =
      (cf.functionName || "(anonymous)") +
      (file ? " " + file + ":" + (cf.lineNumber + 1) + ":" + (cf.columnNumber + 1) : "");
    fns.set(key, (fns.get(key) || 0) + us);
    const fk = file || cf.functionName;
    files.set(fk, (files.get(fk) || 0) + us);
  }
  const top = (m, n) =>
    [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([k, us]) => [k, Math.round(us / 1000)]);
  return {
    sampledMs: Math.round(total / 1000),
    topFunctions: top(fns, 22),
    byFile: top(files, 12),
  };
}

const TRACE_CATEGORIES = [
  "toplevel",
  "devtools.timeline",
  "disabled-by-default-devtools.timeline",
  "v8.execute",
  "blink.user_timing",
];

async function deepPhase(run, browser, page, cdp, label, ms, scroll) {
  const tracing = run.engine === "chromium";
  if (tracing) {
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 250 });
    await cdp.send("Profiler.start");
    await browser.startTracing(page, { categories: TRACE_CATEGORIES });
  }
  const t0 = Date.now();
  const frames = await measureFrames(page, ms, scroll);
  const wall = Date.now() - t0;
  const result = {
    frames: frameStats(frames.deltas),
    seconds: r1(frames.secs),
    scrolledTo: scroll ? frames.reachedY + " of " + frames.pageHeight + "px" : undefined,
    rafCallbacksPerSecond: frames.rafPerSecond,
    styleScansPerSecond: frames.styleScansPerSecond,
    mutationCallbacksPerSecond: frames.mutationCallbacksPerSecond,
    mutationMsPerSecond: frames.mutationMsPerSecond,
    longTasks: frames.longTasks.length,
    longTaskMs: frames.longTasks.reduce((a, [, d]) => a + d, 0),
  };
  if (tracing) {
    const trace = await browser.stopTracing();
    const { profile } = await cdp.send("Profiler.stop");
    result.mainThread = traceSummary(trace, wall);
    result.javascript = profileSummary(profile);
    const stem = resolve(out, `${run.name}-${label}`);
    await writeFile(stem + ".trace.json.gz", gzipSync(trace));
    await writeFile(stem + ".cpuprofile.gz", gzipSync(Buffer.from(JSON.stringify(profile))));
  }
  return result;
}

const report = { base: BASE, at: new Date().toISOString(), runs: {} };

const only = process.env.PROBE_RUNS ? process.env.PROBE_RUNS.split(",") : null;
for (const run of RUNS.filter((r) => !only || only.includes(r.name))) {
  const browser = await pw[run.engine].launch({
    headless: true,
    executablePath: run.engine === "chromium" ? process.env.CHROME_PATH || undefined : undefined,
    args:
      run.engine === "chromium" ? ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : [],
  });
  const contextOptions = run.device ? { ...pw.devices[run.device] } : { ...run.context };
  const results = {};
  for (const path of run.pages) {
    const context = await browser.newContext(contextOptions);
    await context.addInitScript(probeInit, run.variant || "");
    const page = await context.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 300)));
    page.on("console", (m) => {
      if (m.type() === "error") consoleErrors.push(m.text().slice(0, 300));
    });
    let cdp = null;
    const net = new Map();
    let navStart = 0;
    if (run.engine === "chromium") {
      cdp = await context.newCDPSession(page);
      if (run.cpu && run.cpu > 1)
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: run.cpu });
      await cdp.send("Network.enable");
      cdp.on("Network.requestWillBeSent", (e) => {
        if (!navStart && e.type === "Document") navStart = e.timestamp;
        net.set(e.requestId, { url: e.request.url, start: e.timestamp, type: e.type || "" });
      });
      cdp.on("Network.responseReceived", (e) => {
        const r = net.get(e.requestId);
        if (!r) return;
        const h = Object.fromEntries(
          Object.entries(e.response.headers || {}).map(([k, v]) => [k.toLowerCase(), v]),
        );
        Object.assign(r, {
          status: e.response.status,
          type: e.type || r.type,
          cache: h["cache-control"] || "",
          encoding: h["content-encoding"] || "",
          fromCache: !!(e.response.fromDiskCache || e.response.fromMemoryCache),
          server: h["server"] || "",
          cf: h["cf-cache-status"] || "",
        });
      });
      cdp.on("Network.loadingFinished", (e) => {
        const r = net.get(e.requestId);
        if (r) Object.assign(r, { bytes: e.encodedDataLength, end: e.timestamp });
      });
    }
    const url = BASE + path;
    let status = null;
    try {
      const response = await page.goto(url, { waitUntil: "load", timeout: 90_000 });
      status = response ? response.status() : null;
    } catch (e) {
      pageErrors.push("navigation: " + String(e.message).slice(0, 200));
    }
    await page.waitForTimeout(5000);
    const facts = await pageFacts(page).catch((e) => ({ error: String(e.message) }));
    const entry = { url, status, ...facts, pageErrors, consoleErrors: consoleErrors.slice(0, 8) };
    if (path === "/") {
      entry.styleSheetScan = await scanCost(page).catch(() => null);
      entry.heroReady = await page
        .evaluate(() => !!document.querySelector('.uz-ultra[data-field="on"]'))
        .catch(() => null);
    }
    if (cdp) {
      const rows = [...net.values()].filter((r) => r.end);
      const byKind = {};
      for (const r of rows) {
        const k = r.type || "Other";
        byKind[k] = byKind[k] || { files: 0, kb: 0 };
        byKind[k].files++;
        byKind[k].kb = r1(byKind[k].kb + (r.bytes || 0) / 1024);
      }
      entry.transferKbTotal = r1(rows.reduce((a, r) => a + (r.bytes || 0), 0) / 1024);
      entry.requests = rows.length;
      entry.byKind = byKind;
      entry.largest = rows
        .sort((a, b) => (b.bytes || 0) - (a.bytes || 0))
        .slice(0, 14)
        .map((r) => ({
          file: r.url.replace(BASE, "").slice(0, 110),
          kb: kb(r.bytes || 0),
          doneAtMs: Math.round((r.end - navStart) * 1000),
          type: r.type,
          encoding: r.encoding,
          cache: r.cache.slice(0, 60),
        }));
      const doc = rows.find((r) => r.type === "Document");
      if (doc)
        entry.document = {
          server: doc.server,
          cf: doc.cf,
          cache: doc.cache,
          encoding: doc.encoding,
        };
    }
    try {
      await page.screenshot({
        path: resolve(out, `${run.name}${path.replace(/\//g, "_") || "_"}.png`),
      });
    } catch (_) {}
    if (run.deep?.includes(path)) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(800);
      entry.still = await deepPhase(run, browser, page, cdp, "still", 6000, 0);
      entry.scrolling = await deepPhase(run, browser, page, cdp, "scroll", 14000, 1.2);
      try {
        await page.screenshot({
          path: resolve(out, `${run.name}${path.replace(/\//g, "_")}-after-scroll.png`),
        });
      } catch (_) {}
    }
    if (run.warm?.includes(path)) {
      net.clear();
      navStart = 0;
      await page.goto(url, { waitUntil: "load", timeout: 90_000 }).catch(() => null);
      await page.waitForTimeout(3000);
      const warm = await pageFacts(page).catch(() => ({}));
      entry.repeatVisit = {
        firstByte: warm.firstByte,
        firstContentfulPaint: warm.firstContentfulPaint,
        largestPaint: warm.largestPaint,
        load: warm.load,
        longTaskMsSoFar: warm.longTaskMsSoFar,
        transferKb: r1([...net.values()].reduce((a, r) => a + (r.bytes || 0), 0) / 1024),
        fromCache: [...net.values()].filter((r) => r.fromCache).length + " of " + net.size,
      };
    }
    results[path] = entry;
    await context.close();
  }
  await browser.close();
  report.runs[run.name] = results;
  console.log(`\n===== ${run.name} =====`);
  console.log(JSON.stringify(results, null, 1));
}

await writeFile(resolve(out, "summary.json"), JSON.stringify(report, null, 2));
console.log("\nWrote", resolve(out, "summary.json"));
