// Build-time report of what is inside each browser chunk (used by the live speed probe).
// Active only when CHUNK_REPORT is set; writes output/perf-probe/chunks.json and prints the
// JavaScript every page downloads first (the entry and everything it imports statically) and
// what the home page adds, with the largest modules in each.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export function chunkReport() {
  return {
    name: "chunk-report",
    apply: "build",
    generateBundle(_options, bundle) {
      const env = this.environment?.name;
      if (env && env !== "client") return;
      const root = process.cwd();
      const chunks = {};
      for (const [file, c] of Object.entries(bundle)) {
        if (c.type !== "chunk") continue;
        chunks[file] = {
          size: c.code.length,
          isEntry: c.isEntry,
          facade: c.facadeModuleId ? c.facadeModuleId.replace(root, "") : null,
          imports: c.imports,
          dynamicImports: c.dynamicImports,
          css: [...(c.viteMetadata?.importedCss ?? [])],
          modules: Object.entries(c.modules)
            .map(([id, m]) => [id.replace(root, "").replace(/\?.*$/, ""), m.renderedLength])
            .filter(([, n]) => n > 0)
            .sort((a, b) => b[1] - a[1]),
        };
      }
      const closure = (start) => {
        const seen = new Set();
        const walk = (f) => {
          if (seen.has(f) || !chunks[f]) return;
          seen.add(f);
          chunks[f].imports.forEach(walk);
        };
        start.forEach(walk);
        return seen;
      };
      const entries = Object.keys(chunks).filter((f) => chunks[f].isEntry);
      const first = closure(entries);
      const home =
        Object.keys(chunks).find((f) => /src\/routes\/index\.tsx\?tsr-split=component/.test(chunks[f].facade || "")) ||
        Object.keys(chunks).find((f) => /src\/routes\/index\.tsx/.test(chunks[f].facade || ""));
      const homeAdds = home ? [...closure([home])].filter((f) => !first.has(f)) : [];
      const kb = (n) => Math.round(n / 102.4) / 10;
      const lines = [];
      const log = (line) => lines.push(line);
      const describe = (label, files) => {
        const total = files.reduce((a, f) => a + chunks[f].size, 0);
        log(`\n== ${label}: ${files.length} chunks, ${kb(total)} KB (before compression)`);
        const mods = files.flatMap((f) => chunks[f].modules).sort((a, b) => b[1] - a[1]);
        const byPackage = new Map();
        for (const [id, n] of mods) {
          const m = id.match(/node_modules\/(?:\.bun\/[^/]+\/node_modules\/)?((?:@[^/]+\/)?[^/]+)/);
          const key = m
            ? "pkg " + m[1]
            : id.startsWith("/src/")
              ? id.split("/").slice(0, 4).join("/")
              : id;
          byPackage.set(key, (byPackage.get(key) || 0) + n);
        }
        log("  by package / folder:");
        for (const [k, n] of [...byPackage].sort((a, b) => b[1] - a[1]).slice(0, 30))
          log(`    ${kb(n).toString().padStart(7)} KB  ${k}`);
        log("  largest modules:");
        for (const [id, n] of mods.slice(0, 40))
          log(`    ${kb(n).toString().padStart(7)} KB  ${id.slice(-110)}`);
      };
      describe("JavaScript every page loads first", [...first]);
      if (home) describe("Added by the home page", [home, ...homeAdds]);
      const holders = Object.keys(chunks).filter((f) => chunks[f].modules.some(([id]) => /node_modules\/(\.bun\/[^/]+\/node_modules\/)?@supabase\/supabase-js/.test(id)));
      log(`\n== Chunks holding supabase-js: ${holders.map((f) => `${f} (${kb(chunks[f].size)} KB)${first.has(f) ? " [first]" : ""}${homeAdds.includes(f) || f === home ? " [home]" : ""}`).join(", ")}`);
      for (const h of holders) {
        const importers = Object.keys(chunks).filter((f) => chunks[f].imports.includes(h));
        log(`   static importers of ${h}: ${importers.map((f) => `${f} <${(chunks[f].facade || "").slice(-70)}>`).join(" | ") || "none"}`);
        const dyn = Object.keys(chunks).filter((f) => chunks[f].dynamicImports.includes(h));
        log(`   dynamic importers of ${h}: ${dyn.length} chunks, e.g. ${dyn.slice(0, 4).map((f) => (chunks[f].facade || f).slice(-60)).join(" | ")}`);
      }
      const indexChunks = Object.keys(chunks).filter((f) => /src\/routes\/index\.tsx/.test(chunks[f].facade || ""));
      log(`\n== Home route chunks: ${indexChunks.map((f) => `${f} <${chunks[f].facade.slice(-50)}> imports ${chunks[f].imports.join(",")}`).join(" ; ") || "none found"}`);
      const css = new Set([...first].flatMap((f) => chunks[f].css));
      log(`\n== CSS files every page loads first: ${[...css].join(", ")}`);
      mkdirSync(resolve(root, "output/perf-probe"), { recursive: true });
      writeFileSync(resolve(root, "output/perf-probe/chunks.txt"), lines.join("\n") + "\n");
      writeFileSync(
        resolve(root, "output/perf-probe/chunks.json"),
        JSON.stringify({ entries, first: [...first], home, homeAdds, chunks }, null, 1),
      );
    },
  };
}
