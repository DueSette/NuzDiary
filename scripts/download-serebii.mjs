// Downloads Serebii's Pokéarth location pages for the official games whose decompilations don't
// give their trainers and items (Diamond/Pearl/Platinum, Gen 5–7), for build-area-details.mjs.
//
//   node scripts/download-serebii.mjs
//
// Starts from one page per region and follows only each page's own location menu and its
// links to other versions of the same place, within the regions below. Pages already saved are
// skipped, so a stopped run picks up where it left off. One request every 1.5 s.
// Serebii's robots.txt allows these pages. Saved under data-source/serebii (not in git).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const SITE = "https://www.serebii.net";
const OUT = "data-source/serebii";
const DELAY_MS = 1500;
const MAX_PAGES = 1500;

/** Where each region's pages are, and a page to start from */
const REGIONS = [
  ["/pokearth/sinnoh/4th/", "route201.shtml"], // Diamond, Pearl, Platinum (not Brilliant Diamond/Shining Pearl)
  ["/pokearth/unova/", "route1.shtml"],
  ["/pokearth/kalos/", "route1.shtml"],
  ["/pokearth/hoenn/", "route101.shtml"],
  ["/pokearth/alola/", "route1.shtml"],
];
const inScope = (path) =>
  /^\/pokearth\/[\w/-]+\.shtml$/.test(path) &&
  !/\/index\.shtml$/.test(path) &&
  REGIONS.some(([prefix]) => path.startsWith(prefix)) &&
  // Brilliant Diamond/Shining Pearl pages sit in /sinnoh/ itself; Diamond/Pearl/Platinum in /sinnoh/4th/
  !(path.startsWith("/pokearth/sinnoh/") && !path.startsWith("/pokearth/sinnoh/4th/")) &&
  // Ruby/Sapphire/Emerald (the decompilations cover them)
  !path.startsWith("/pokearth/hoenn/3rd/");

const fileFor = (path) => `${OUT}${path.replace(/\.shtml$/, ".html")}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Location pages a page links to: its menu's options and its other-version links */
function linksIn(html, from) {
  const found = new Set();
  for (const m of html.matchAll(/<option value="([^"]+\.shtml)"/g)) found.add(m[1]);
  for (const m of html.matchAll(/<a href="([^"]+\.shtml)"/g)) found.add(m[1]);
  return [...found]
    .map((href) => (href.startsWith("/") ? href : new URL(href, SITE + from).pathname))
    // A Diamond/Pearl/Platinum page's menu links the Brilliant Diamond/Shining Pearl pages
    .map((path) => (from.startsWith("/pokearth/sinnoh/4th/") ? path.replace(/^\/pokearth\/sinnoh\/(?!4th\/)/, "/pokearth/sinnoh/4th/") : path))
    .filter(inScope);
}

const queue = REGIONS.map(([prefix, start]) => prefix + start);
const seen = new Set(queue);
let fetched = 0;
let failed = 0;
while (queue.length && seen.size <= MAX_PAGES) {
  const path = queue.shift();
  const file = fileFor(path);
  let html;
  if (existsSync(file)) {
    html = readFileSync(file, "latin1");
  } else {
    await sleep(DELAY_MS);
    const response = await fetch(SITE + path, { headers: { "User-Agent": "NuzDiary-data-build/1.0" } });
    if (!response.ok) {
      console.log(`${path}: HTTP ${response.status}`);
      failed++;
      continue;
    }
    html = Buffer.from(await response.arrayBuffer()).toString("latin1");
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html, "latin1");
    fetched++;
    if (fetched % 25 === 0) console.log(`${fetched} pages fetched, ${queue.length} to go`);
  }
  for (const link of linksIn(html, path)) {
    if (!seen.has(link)) {
      seen.add(link);
      queue.push(link);
    }
  }
}
console.log(`Done: ${fetched} fetched, ${failed} failed, ${seen.size} pages known${seen.size > MAX_PAGES ? " (stopped at the page limit)" : ""}`);
