// The pricing page, offline: the real route and its cards, with sample plans shaped like the live
// ones (Free, Uzywa, Plus, Pro, Max, Books Reader, the Emith top-up). Sign-in, the header and the
// server calls are fixtures; nothing reaches the network. Saves screenshots at 390, 768, 1194 and
// 1280 to output/pricing-preview and fails on page errors, sideways scrolling or remote requests.
// Run: PLAYWRIGHT_MODULE=… node scripts/check-pricing-look.mjs   (--serve to open it by hand)
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";

const root = process.cwd(),
  out = resolve(root, "output/pricing-preview");
await mkdir(out, { recursive: true });

const plan = (slug, name, tagline, cents, seconds, period, requests, extra = {}) => ({
  slug,
  name,
  tagline,
  price_cents: cents,
  yearly_cents: 0,
  once_cents: 0,
  billing_months: 1,
  billing_kind: "monthly",
  published: true,
  currency: "USD",
  free_talk_seconds: seconds,
  free_talk_period: period,
  max_groq_requests: requests,
  ...extra,
});
const PLANS = [
  plan("starter", "Free", "Your first steps with Uzywa", 0, 600, "lifetime", 30),
  plan(
    "uzyra",
    "Uzywa",
    "Talk with Uzywa every day, and every study tool.",
    2300,
    1800,
    "daily",
    500,
    {
      highlight: true,
    },
  ),
  plan("uzyra_plus", "Uzywa Plus", "More time with Uzywa every day.", 3000, 2400, "daily", 750),
  plan("uzyra_pro", "Uzywa Pro", "For learners who talk every day.", 4000, 3000, "daily", 1000),
  plan("uzyra_max", "Uzywa Max", "A full hour with Uzywa every day.", 5000, 3600, "daily", 1500),
  plan(
    "books_reader",
    "Books Reader",
    "For readers: Uzywa beside every page, 10,000 times a month.",
    1700,
    0,
    "daily",
    10000,
  ),
];

const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {createRootRoute,createRoute,createRouter,RouterProvider,Outlet} from '@tanstack/react-router';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {Route as Pricing} from './src/routes/pricing';
const params=new URLSearchParams(location.search);
window.qaData={plans:${JSON.stringify(PLANS)},signedIn:params.get('user')==='1'};
const client=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}});
const rootRoute=createRootRoute({component:()=> <QueryClientProvider client={client}><Outlet/></QueryClientProvider>});
const pricing=Pricing.update({id:'/pricing',path:'/pricing',getParentRoute:()=>rootRoute});
const stub=(path)=>createRoute({getParentRoute:()=>rootRoute,path,component:()=> <h1>Preview {path}</h1>});
const router=createRouter({routeTree:rootRoute.addChildren([pricing,stub('/'),stub('/register'),stub('/study'),stub('/checkout'),stub('/settings')])});
createRoot(document.getElementById('app')).render(<RouterProvider router={router}/>);
`;

const bundle = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: root },
  bundle: true,
  format: "iife",
  platform: "browser",
  write: false,
  outdir: resolve(out, "bundle"),
  alias: { "@": resolve(root, "src") },
  external: ["/fonts/*", "/assets/*", "/media/*"],
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "offline-pricing-boundaries",
      setup(b) {
        b.onResolve(
          {
            filter:
              /(^@tanstack\/react-start$|[\\/]useAuth$|[\\/]useSiteSettings$|[\\/]ProHeader$|\.functions$)/,
          },
          (args) => ({ path: args.path, namespace: "fixture" }),
        );
        b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => {
          if (path === "@tanstack/react-start")
            return { contents: "export const useServerFn=f=>f;" };
          if (path.endsWith("useAuth"))
            return {
              contents: `export function useAuth(){const q=window.qaData;return {user:q.signedIn?{id:'u1',email:'learner@example.com'}:null,profile:null,loading:false,isAdmin:false}}`,
            };
          if (path.endsWith("useSiteSettings"))
            return { contents: "export const useSiteSettings=()=>({credit_packs_enabled:false});" };
          if (path.endsWith("ProHeader"))
            // A stand-in for the site's white header pill (the real one is unchanged).
            return {
              loader: "tsx",
              resolveDir: root,
              contents: `import React from 'react';export function ProHeader(){return <header className="rh-bar sticky z-50"><div className="rh-bar-inner uz-header-shell"><strong style={{letterSpacing:'.32em',fontSize:15}}>UZYWA</strong><nav style={{display:'flex',gap:28}} className="qa-nav"><span>Start learning</span><span>Games</span><span>Library</span><span style={{textDecoration:'underline',textUnderlineOffset:8}}>Pricing</span><span>Resources</span></nav><span>EN</span></div></header>}`,
            };
          return {
            contents: `
const wait=()=>new Promise(r=>setTimeout(r,20));
export async function listPlans(){await wait();return structuredClone(window.qaData.plans)}
export async function myPlanUsage(){await wait();return window.qaData.signedIn?{plan:window.qaData.plans[0],is_admin:false}:null}
export async function listEmithPacks(){await wait();return [{slug:'emith_250',name:'Emith top-up',requests:250,price_cents:300,currency:'USD',max_quantity:20,active:true}]}
export async function updateSiteSettings(){return {}}
`,
          };
        });
      },
    },
  ],
});

const source = await readFile(resolve(root, "src/styles.css"), "utf8");
const compiler = await compile(source, { base: root, onDependency: () => {} });
const candidates = new Set();
const files = [
  "src/routes/pricing.tsx",
  ...(await readdir(resolve(root, "src/components/pricing")))
    .filter((n) => n.endsWith(".tsx"))
    .map((n) => "src/components/pricing/" + n),
];
for (const file of files)
  for (const token of (await readFile(resolve(root, file), "utf8")).match(/[\w!:/.[\]#%(),+-]+/g) ??
    [])
    candidates.add(token);
const css =
  compiler.build([...candidates]) +
  bundle.outputFiles.find((file) => file.path.endsWith(".css")).text +
  "@media (max-width:1023px){.qa-nav{display:none!important}}";

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/client.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(bundle.outputFiles.find((file) => file.path.endsWith(".js")).text);
  }
  if (url.pathname === "/client.css") {
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  if (url.pathname.startsWith("/assets/fonts/")) {
    const name = url.pathname.slice("/assets/fonts/".length);
    try {
      if (!/^[\w.-]+\.woff2$/.test(name)) throw new Error("not a font");
      res.setHeader("Content-Type", "font/woff2");
      return res.end(await readFile(resolve(root, "src/assets/fonts", name)));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  if (url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/media/")) {
    const base = resolve(root, "public"),
      path = resolve(base, "." + url.pathname);
    if (!path.startsWith(base + sep)) {
      res.statusCode = 403;
      return res.end();
    }
    try {
      const type = { ".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png" };
      res.setHeader("Content-Type", type[extname(path)] ?? "application/octet-stream");
      return res.end(await readFile(path));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/client.css"></head><body style="margin:0"><div id="app"></div><script src="/client.js"></script></body></html>',
  );
});
await new Promise((done) =>
  server.listen(process.argv.includes("--serve") ? 4180 : 0, "127.0.0.1", done),
);
const origin = "http://127.0.0.1:" + server.address().port;
if (process.argv.includes("--serve")) {
  console.log("Offline pricing preview: " + origin + "/pricing");
  await new Promise(() => {});
}

const pw = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const engine = process.env.BROWSER || "chromium";
const browser = await pw[engine].launch({ headless: true });
try {
  for (const width of [390, 768, 1194, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [],
      remote = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (r) => {
      if (!r.url().startsWith(origin) && !r.url().startsWith("data:")) remote.push(r.url());
    });
    await page.goto(origin + "/pricing");
    await page.getByRole("heading", { level: 1, name: "Plans and pricing" }).waitFor();
    await page.locator(".pr-plan").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(600);
    assert.equal(await page.locator(".pr-plan").count(), 5, "five plan cards");
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1),
      false,
      `${engine} ${width} sideways scroll`,
    );
    // The page is dark and the plan text is light.
    const bg = await page.evaluate(
      () => getComputedStyle(document.querySelector(".pr-dark")).backgroundColor,
    );
    assert.equal(bg, "rgb(12, 12, 16)");
    await page.screenshot({ path: resolve(out, `${engine}-${width}-top.png`) });
    await page.screenshot({ path: resolve(out, `${engine}-${width}-full.png`), fullPage: true });
    // Small copies that can be printed into the job log (PRINT_PREVIEW=1), for readers who can't
    // download the artifact.
    if (process.env.PRINT_PREVIEW && engine === "chromium")
      for (const full of [false, true]) {
        const jpg = await page.screenshot({ type: "jpeg", quality: 62, fullPage: full });
        console.log(`PREVIEW ${width}-${full ? "full" : "top"} ${jpg.toString("base64")}`);
      }
    assert.deepEqual(errors, [], `${engine} ${width} page errors`);
    assert.deepEqual(remote, [], `${engine} ${width} remote requests`);
    await page.close();
  }
  console.log(`Pricing preview checked in ${engine}; screenshots in output/pricing-preview.`);
} finally {
  await browser.close();
  server.close();
}
