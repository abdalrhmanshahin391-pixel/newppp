// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { mcpPlugin } from "@lovable.dev/mcp-js/stacks/tanstack/vite";
import path from "node:path";
import { nodePolyfills } from "vite-plugin-node-polyfills";
import { chunkReport } from "./scripts/chunk-report-plugin.mjs";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  plugins: [
    mcpPlugin(),
    // No global Buffer: browsers have none, and the code that looks for one in the browser
    // (seroval, storage-js) checks `typeof Buffer` first and uses its browser path. Injecting the
    // polyfill put 27 KB into the script every page loads first.
    nodePolyfills({ include: ["events"], globals: { Buffer: false } }),
    ...(process.env.CHUNK_REPORT ? [chunkReport()] : []),
  ],
  // rehype-katex ships its own nested copy of katex; without deduping, the
  // mhchem extension (\ce{...} chemistry) would be loaded into a different
  // instance than the one that renders the math.
  vite: {
    // Cloudflare provides this module at runtime. Keep it out of the server
    // bundle so Lovable's Worker can expose request-time secret bindings.
    ssr: {
      external: ["cloudflare:workers"],
    },
    build: {
      rollupOptions: {
        external: ["cloudflare:workers"],
      },
    },
    resolve: {
      dedupe: ["katex"],
      alias: [
        // Pipecat's browser SDK uses the standard EventEmitter API. Force the
        // maintained browser shim instead of Vite's empty node builtin stub.
        {
          find: /^events$/,
          replacement: path.resolve(process.cwd(), "node_modules/events/events.js"),
        },
        {
          find: "entities/lib/decode.js",
          replacement: path.resolve(process.cwd(), "node_modules/entities/lib/decode.js"),
        },
        {
          find: "entities/lib/encode.js",
          replacement: path.resolve(process.cwd(), "node_modules/entities/lib/encode.js"),
        },
        // Exact match only: parse5 imports "entities/decode" from its own
        // nested entities v6 copy, which must not be rewritten to v4.5.0.
        { find: /^entities$/, replacement: path.resolve(process.cwd(), "node_modules/entities") },
      ],
    },
  },
});
