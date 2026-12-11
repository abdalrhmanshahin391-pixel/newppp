// Helpers for the live speed probe (perf-probe.mjs, perf-attribution.mjs): what runs in the page,
// frame timing, page facts, and summaries of Chromium traces and JavaScript profiles.
import { writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";

// Runs in the page before any of its own scripts.
export function probeInit(variant) {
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

export const pct = (sorted, p) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0;
export const r1 = (n) => Math.round(n * 10) / 10;
export const kb = (n) => Math.round(n / 102.4) / 10;

export function frameStats(deltas) {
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

// Frame times for `ms` (or until the bottom when scrolling at `scroll` px per ms). With `sections`
// ([label, selector] pairs), each frame is also filed under the section at the middle of the screen.
export async function measureFrames(page, ms, scroll, sections = []) {
  const result = await page.evaluate(
    ({ ms, scroll, sections }) =>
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
        const marks = sections
          .map(([label, selector]) => {
            const el = document.querySelector(selector);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { label, top: r.top + scrollY, bottom: r.bottom + scrollY };
          })
          .filter(Boolean);
        const bySection = {};
        const deltas = [];
        const start = performance.now();
        let last = 0;
        let pos = scrollY;
        let bottom = document.documentElement.scrollHeight - innerHeight - 2;
        let frames = 0;
        const step = (t) => {
          if (last) {
            const d = t - last;
            deltas.push(d);
            if (marks.length) {
              const c = pos + innerHeight / 2;
              const m = marks.find((x) => c >= x.top && c < x.bottom);
              (bySection[m ? m.label : "other"] ||= []).push(d);
            }
            if (scroll) {
              pos += Math.max(1, d * scroll);
              window.scrollTo({ top: pos, behavior: "instant" });
            }
          }
          last = t;
          if (scroll && ++frames % 30 === 0)
            bottom = document.documentElement.scrollHeight - innerHeight - 2;
          const end = t - start >= ms || (scroll && pos >= bottom);
          if (!end) raf(step);
          else {
            const secs = (performance.now() - start) / 1000;
            done({
              deltas,
              bySection,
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
    { ms, scroll, sections },
  );
  result.sections = Object.fromEntries(
    Object.entries(result.bySection).map(([label, d]) => {
      const st = frameStats(d);
      return [
        label,
        { frames: st.frames, fps: st.fps, p90: st.p90, worst: st.worst, over25ms: st.over25ms },
      ];
    }),
  );
  delete result.bySection;
  return result;
}

// How long one full pass over every CSS rule takes (what the motion watcher does per scan).
export async function scanCost(page) {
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

export async function pageFacts(page) {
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
export function traceSummary(buffer, windowMs) {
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
export function profileSummary(profile) {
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

export const TRACE_CATEGORIES = [
  "toplevel",
  "devtools.timeline",
  "disabled-by-default-devtools.timeline",
  "v8.execute",
  "blink.user_timing",
];

export async function deepPhase(run, browser, page, cdp, label, ms, scroll, out, sections) {
  const tracing = run.engine === "chromium";
  if (tracing) {
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: 250 });
    await cdp.send("Profiler.start");
    await browser.startTracing(page, { categories: TRACE_CATEGORIES });
  }
  const t0 = Date.now();
  const frames = await measureFrames(page, ms, scroll, sections);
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
    sections: frames.sections,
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
