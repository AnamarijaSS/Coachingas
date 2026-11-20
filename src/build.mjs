/**
 * Prerender both language pages to static HTML.
 *
 * The site's content lives in src/content*.js and is assembled by src/render.js
 * in the browser. That means an empty <main> in the shipped HTML, which is poor
 * for search engines and for anyone whose JS does not run. This script renders
 * each page in headless Chromium, captures the resulting DOM, and writes it to
 * the repo root as the deployed HTML. Interactivity afterwards is app.js only.
 *
 * Run from the repo root:  node src/build.mjs
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

// Playwright is installed globally in this environment and only resolves
// through CommonJS lookup, not ESM's node_modules walk from this file.
const { chromium } = createRequire(import.meta.url)("playwright");

const SRC = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SRC, "..");
const STAGE = fs.mkdtempSync(path.join(process.env.TMPDIR || "/tmp", "prerender-"));
const PORT = 8111;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

const PAGES = [
  { out: "index.html", url: "/", label: "sl" },
  { out: "en/index.html", url: "/en/", label: "en" },
];

function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

// Stage exactly what the page needs to render itself.
copy(path.join(SRC, "index.html"), path.join(STAGE, "index.html"));
copy(path.join(SRC, "en/index.html"), path.join(STAGE, "en/index.html"));
for (const f of ["content.js", "content.en.js", "render.js"]) {
  copy(path.join(SRC, f), path.join(STAGE, f));
}
copy(path.join(ROOT, "style.css"), path.join(STAGE, "style.css"));
for (const f of fs.readdirSync(path.join(ROOT, "assets"))) {
  copy(path.join(ROOT, "assets", f), path.join(STAGE, "assets", f));
}

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const fp = path.join(STAGE, p);
  if (!fp.startsWith(STAGE) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
    res.writeHead(404);
    return res.end("not found");
  }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(fp)] || "application/octet-stream" });
  fs.createReadStream(fp).pipe(res);
});

function postProcess(html) {
  // The inline head script adds this at runtime. Baked in, it would hide every
  // .reveal section for anyone whose JS never runs.
  html = html.replace(/^<html([^>]*?)\sclass="js"/, "<html$1");

  // Captured mid-scroll state: let the animation play fresh for real visitors.
  html = html.replace(/\sclass="([^"]*?)\s*is-visible\s*([^"]*?)"/g, (m, a, b) => {
    const cls = `${a} ${b}`.trim().replace(/\s+/g, " ");
    return cls ? ` class="${cls}"` : "";
  });

  // The content is now in the markup, so the fallback block is redundant and
  // its <h1> would be a second one on the page.
  html = html.replace(/<noscript>[\s\S]*?<\/noscript>/g, "");

  // Swap the renderer for the small interactivity-only script.
  html = html.replace(/<script src="\/(content(\.en)?|render)\.js"><\/script>/g, "");
  html = html.replace("</body>", '<script src="/app.js" defer></script></body>');

  return "<!doctype html>" + html;
}

const browser = await chromium.launch();
await new Promise((r) => server.listen(PORT, r));

for (const page of PAGES) {
  const tab = await browser.newPage();
  const errors = [];
  tab.on("pageerror", (e) => errors.push(String(e)));
  tab.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await tab.goto(`http://localhost:${PORT}${page.url}`, { waitUntil: "networkidle" });
  await tab.waitForSelector("#b2cPrograms > *", { timeout: 15000 });

  if (errors.length) {
    console.error(`\n${page.label}: refusing to write, page reported errors:`);
    errors.forEach((e) => console.error("  " + e));
    process.exitCode = 1;
    await browser.close();
    server.close();
    process.exit(1);
  }

  const html = postProcess(await tab.evaluate(() => document.documentElement.outerHTML));
  const dest = path.join(ROOT, page.out);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, html, "utf-8");

  const h1 = (html.match(/<h1[\s>]/g) || []).length;
  console.log(`${page.label.padEnd(3)} -> ${page.out.padEnd(14)} ${(html.length / 1024).toFixed(1)} KB  h1=${h1}`);

  await tab.close();
}

await browser.close();
server.close();
fs.rmSync(STAGE, { recursive: true, force: true });
console.log("\nprerender complete");
