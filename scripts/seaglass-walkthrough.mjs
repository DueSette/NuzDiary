// Reads boss teams from Mr. Walkthroughs' Emerald Seaglass walkthrough
// (https://mrwalkthroughs.com/pokemon-emerald-seaglass/), saved as
// data-source/hacks/seaglass-walkthrough/part-1.html … part-30.html.
//
// Each battle is an HTML table: a row with the trainer ("Gym Leader Norman"), maybe a
// "Location: …" row or a "Pokémon | Type | Weakness" header, then one row per Pokémon,
// "Slaking (Lv. 31)". Several trainers can share a table. The site lists species and levels
// only: no moves, abilities, items or natures.
//
// Only the facts (who has which Pokémon at what level) are taken; nothing else from the pages.

import { existsSync, readFileSync } from "node:fs";

export const WALKTHROUGH_DIR = "data-source/hacks/seaglass-walkthrough";
export const WALKTHROUGH_URL = "https://mrwalkthroughs.com/pokemon-emerald-seaglass/";
const PARTS = 30;

const text = (html) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#8217;|&rsquo;/g, "’")
    .replace(/&amp;|&#038;/g, "&")
    .replace(/&#[0-9]+;|&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** "Slaking (Lv. 31)" or "Grovyle / Combuskin / Marshtomp (lv. 20)" → species and level */
const MON = /^(.+?)\s*\((?:[^)]*?,\s*)?Lv\.?\s*(\d+)\)$/i;

/**
 * Every trainer in the walkthrough's tables, in page order: `{ page, trainer, team }`, where
 * each team member is `{ species: string[], level }` (several species when the site lists
 * one per starter, "Treecko / Torchic / Mudkip"). Species are as the site spells them.
 * Null when the pages haven't been downloaded.
 */
export function readWalkthroughTeams() {
  if (!existsSync(`${WALKTHROUGH_DIR}/part-1.html`)) return null;
  const trainers = [];
  for (let page = 1; page <= PARTS; page++) {
    const html = readFileSync(`${WALKTHROUGH_DIR}/part-${page}.html`, "utf8");
    for (const table of html.match(/<table[\s\S]*?<\/table>/g) ?? []) {
      let current = null;
      for (const row of table.split(/<\/tr>/)) {
        const cells = row.split(/<\/t[dh]>/).map(text).filter(Boolean);
        if (cells.length === 0) continue;
        const mon = cells[0].match(MON);
        if (mon) {
          current?.team.push({ species: mon[1].split("/").map((s) => s.trim()), level: Number(mon[2]) });
        } else if (cells.length === 1 && !/^Location\s*:/i.test(cells[0]) && !/\[show\]/.test(cells[0])) {
          current = { page, trainer: cells[0], team: [] };
          trainers.push(current);
        }
      }
    }
  }
  return trainers.filter((t) => t.team.length > 0);
}
