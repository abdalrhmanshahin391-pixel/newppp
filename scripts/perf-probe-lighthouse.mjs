// Prints the parts of Lighthouse reports that explain a slow page (see perf-probe.mjs).
// Run: node scripts/perf-probe-lighthouse.mjs output/perf-probe
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const dir = process.argv[2] || "output/perf-probe";
const files = (await readdir(dir)).filter((f) => f.endsWith(".report.json"));
const ms = (v) => (typeof v === "number" ? Math.round(v) + " ms" : "-");
const kb = (v) => (typeof v === "number" ? Math.round(v / 1024) + " KB" : "-");
const short = (u) =>
  String(u || "")
    .replace(/^https?:\/\/[^/]+/, "")
    .slice(0, 100);

for (const file of files) {
  const lh = JSON.parse(await readFile(resolve(dir, file), "utf8"));
  const a = lh.audits || {};
  const items = (id) => a[id]?.details?.items || [];
  console.log(`\n===== Lighthouse ${file} (${lh.finalDisplayedUrl || lh.finalUrl}) =====`);
  console.log("score", Math.round((lh.categories?.performance?.score ?? 0) * 100));
  for (const id of [
    "first-contentful-paint",
    "largest-contentful-paint",
    "speed-index",
    "total-blocking-time",
    "cumulative-layout-shift",
    "interactive",
    "server-response-time",
    "max-potential-fid",
  ])
    if (a[id]) console.log(`${id}: ${a[id].displayValue || ms(a[id].numericValue)}`);
  console.log(
    "total bytes:",
    kb(a["total-byte-weight"]?.numericValue),
    "| dom:",
    a["dom-size"]?.displayValue,
  );
  const diag = items("diagnostics")[0];
  if (diag)
    console.log(
      `requests ${diag.numRequests}, scripts ${diag.numScripts}, stylesheets ${diag.numStylesheets}, fonts ${diag.numFonts}, tasks>50ms ${diag.numTasksOver50ms}, task time ${ms(diag.totalTaskTime)}, rtt ${ms(diag.rtt)}, throughput ${Math.round((diag.throughput || 0) / 1024)} KB/s`,
    );
  console.log(
    "main thread:",
    items("mainthread-work-breakdown")
      .map((i) => `${i.groupLabel || i.group} ${ms(i.duration)}`)
      .join(", "),
  );
  console.log("script time by file:");
  for (const i of items("bootup-time").slice(0, 8))
    console.log(
      `  ${short(i.url)}  total ${ms(i.total)} (run ${ms(i.scripting)}, parse ${ms(i.scriptParseCompile)})`,
    );
  console.log("render-blocking:");
  for (const i of items("render-blocking-resources").slice(0, 8))
    console.log(`  ${short(i.url)}  ${kb(i.totalBytes)}  wasted ${ms(i.wastedMs)}`);
  console.log("unused JavaScript:");
  for (const i of items("unused-javascript").slice(0, 8))
    console.log(`  ${short(i.url)}  ${kb(i.totalBytes)}, unused ${kb(i.wastedBytes)}`);
  console.log("unused CSS:");
  for (const i of items("unused-css-rules").slice(0, 5))
    console.log(`  ${short(i.url)}  ${kb(i.totalBytes)}, unused ${kb(i.wastedBytes)}`);
  const lcp = items("largest-contentful-paint-element");
  if (lcp.length) console.log("largest paint element:", JSON.stringify(lcp).slice(0, 600));
  console.log("long tasks:");
  for (const i of items("long-tasks").slice(0, 10))
    console.log(`  ${short(i.url)}  ${ms(i.duration)} at ${ms(i.startTime)}`);
  console.log("non-composited animations:", items("non-composited-animations").length);
  for (const id of [
    "font-display",
    "uses-long-cache-ttl",
    "uses-text-compression",
    "modern-image-formats",
    "uses-responsive-images",
    "efficient-animated-content",
    "offscreen-images",
    "duplicated-javascript",
    "legacy-javascript",
    "third-party-summary",
    "uses-rel-preconnect",
    "prioritize-lcp-image",
  ])
    if (a[id] && a[id].score !== null && a[id].score < 0.9)
      console.log(
        `${id}: ${a[id].displayValue || ""} ${items(id)
          .slice(0, 4)
          .map((i) => short(i.url) + " " + kb(i.totalBytes ?? i.wastedBytes))
          .join(" | ")}`,
      );
  console.log("largest requests:");
  for (const i of [...items("network-requests")]
    .sort((x, y) => (y.transferSize || 0) - (x.transferSize || 0))
    .slice(0, 12))
    console.log(
      `  ${kb(i.transferSize)}  ${i.resourceType}  ${short(i.url)}  done ${ms(i.networkEndTime)}`,
    );
}
