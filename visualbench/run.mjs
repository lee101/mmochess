// Visual bench: screenshots key pages / game states at 4 viewports and flags
// horizontal overflow, broken images, small tap targets and JS errors.
// Usage: BASE=http://127.0.0.1:9124 node visualbench/run.mjs  (server must be running)
import { mkdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "shots");
const BASE = process.env.BASE || "http://127.0.0.1:9124";
const PAGES = (process.env.PAGES || "/,/versus,/play,/classic1v1,/classic1v1/ai,/blog").split(",");
const VIEWPORTS = [
  { name: "phone-se", width: 320, height: 568, mobile: true },
  { name: "phone", width: 390, height: 844, mobile: true },
  { name: "tablet", width: 820, height: 1180, mobile: true },
  { name: "desktop", width: 1366, height: 800, mobile: false },
];
const only = process.env.VP ? process.env.VP.split(",") : null;

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const problems = [];

for (const vp of VIEWPORTS) {
  if (only && !only.includes(vp.name)) continue;
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile, deviceScaleFactor: 2 });
  // keep third-party noise (ads/analytics) out of the bench
  await ctx.route(/googlesyndication|google-analytics|twohelixes|platform\.twitter/, (r) => r.abort());
  for (const path of PAGES) {
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const t0 = Date.now();
    await page.goto(BASE + path, { waitUntil: "load" });
    await page.waitForTimeout(900);
    const loadMs = Date.now() - t0;
    const r = await page.evaluate((mobile) => {
      const de = document.documentElement;
      const small = [];
      if (mobile) {
        for (const el of document.querySelectorAll("a, button, input, select")) {
          const b = el.getBoundingClientRect();
          if (!b.width || !b.height || getComputedStyle(el).visibility === "hidden") continue;
          if (el.closest(".gameon-board, footer, p, li")) continue;
          if (b.height < 40 || b.width < 40) small.push(`${el.tagName.toLowerCase()}:${(el.textContent || "").trim().slice(0, 20)} ${Math.round(b.width)}x${Math.round(b.height)}`);
        }
      }
      const broken = [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src);
      const board = document.querySelector(".gameon-board");
      const bb = board && board.getBoundingClientRect();
      const piece = document.querySelector(".chess-piece");
      const pb = piece && piece.getBoundingClientRect();
      return { overflow: de.scrollWidth - de.clientWidth, small, broken,
        board: bb ? `${Math.round(bb.width)}x${Math.round(bb.height)}` : null,
        piece: pb ? `${Math.round(pb.width)}x${Math.round(pb.height)}` : null };
    }, vp.mobile);
    const tag = `${vp.name} ${path}`;
    console.log(`${tag}: load ${loadMs}ms board=${r.board} cell=${r.piece}`);
    if (r.overflow > 0) problems.push(`${tag}: horizontal overflow ${r.overflow}px`);
    if (r.broken.length) problems.push(`${tag}: broken images ${r.broken.join(",")}`);
    if (r.small.length) problems.push(`${tag}: small tap targets ${r.small.slice(0, 4).join("; ")}`);
    if (errors.length) problems.push(`${tag}: JS errors ${errors.slice(0, 3).join(" | ")}`);
    await page.screenshot({ path: join(OUT, `${vp.name}${path.replace(/\//g, "_") || "_"}.png`), fullPage: false });
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log(problems.length ? "\nPROBLEMS:\n" + problems.join("\n") : "\nno problems");
