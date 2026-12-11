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
import { resolve } from "node:path";
import { deepPhase, kb, pageFacts, probeInit, r1, scanCost } from "./perf-probe-lib.mjs";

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
      entry.still = await deepPhase(run, browser, page, cdp, "still", 6000, 0, out);
      entry.scrolling = await deepPhase(run, browser, page, cdp, "scroll", 14000, 1.2, out);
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
