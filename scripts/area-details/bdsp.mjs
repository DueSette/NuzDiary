// Brilliant Diamond and Shining Pearl's regular trainers for the roadmap.
//
// From Bulbapedia's Sinnoh location pages (their wikitext, saved in data-source/bulbapedia/dp: see
// diamond-pearl.mjs for how they're fetched). Only facts are taken: each {{Trainerentry}} marked
// game=BDSP in a page's "Trainers" section (class, name, Pokémon and levels). Rematches (the
// Vs. Seeker's, after a table's "Rematch" divider) and named characters' {{Party}} boxes (Barry,
// the leaders, Team Galactic's bosses: milestones on the roadmap) are left out.
//
// A page whose place has no wild Pokémon (most towns) is shown in the area the story reaches it
// from (TOWNS below). Gaps: items, and the trainers of places without a saved page (most Gyms,
// the Grand Underground).

import { existsSync, readdirSync, readFileSync } from "node:fs";

export const games = ["brilliantdiamond", "shiningpearl"];

const WIKI = "data-source/bulbapedia/dp/";
const key = (text) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Pages of places without an area of their own → the area they're shown in
const TOWNS = {
  "Sandgem Town": "Route 201",
  "Jubilife City": "Route 202",
  "Floaroma Town": "Valley Windworks",
  "Floaroma Meadow": "Valley Windworks",
  "Team Galactic Eterna Building": "Eterna City",
  "Eterna Gym": "Eterna City",
  "Solaceon Town": "Route 209",
  "Veilstone City": "Route 215",
  "Galactic Warehouse": "Route 215",
  "Hotel Grand Lake": "Valor Lakefront",
  "Pokémon Mansion": "Route 212",
  "Team Galactic HQ": "Snowpoint Temple",
  "Spear Pillar": "Snowpoint Temple",
  "Pokémon League (Sinnoh)": "Victory Road",
  "Fight Area": "Route 225",
  "Survival Area": "Route 225",
  "Hall of Origin": "Sendoff Spring",
  "Flower Paradise": "Sendoff Spring",
  "Newmoon Island": "Sendoff Spring",
  "Fullmoon Island": "Canalave City",
};
// Headings under "Trainers" that name a game, not a place
const GAME_HEADING = /^(Pokémon )?(Brilliant Diamond|Diamond|Platinum)|^Generation /;

/** Wikitext → plain text */
const plain = (text) =>
  text
    .replace(/\{\{tt\|([^|{}]*)\|[^{}]*\}\}/gi, "")
    .replace(/\{\{[^{}|]*\|(?:[^{}|]*\|)*([^{}|]*)\}\}/g, "$1")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, "$1")
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/'''?/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** A template's top-level parts */
function splitParts(text) {
  const parts = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    const two = text.slice(i, i + 2);
    if (two === "{{" || two === "[[") { depth++; i++; continue; }
    if (two === "}}" || two === "]]") { depth--; i++; continue; }
    if (text[i] === "|" && depth === 0) { parts.push(text.slice(start, i)); start = i + 1; }
  }
  parts.push(text.slice(start));
  return parts.map((p) => p.trim());
}

/** {{Trainerentry|sprite|class|name|money|count|dex|species|gender|level|item|...}} (named parameters dropped) */
function trainerEntry(parts, speciesNames, page) {
  const positional = parts.filter((p) => !/^[\w ]+=/.test(p));
  const [, cls, person, money, count] = positional;
  const mons = [];
  for (let n = 0; n < Number(count); n++) {
    const [, species, , level] = positional.slice(5 + n * 5, 10 + n * 5);
    const name = speciesNames.get(key(plain(species ?? "")));
    if (!name) throw new Error(`bdsp: unknown species "${species}" (${cls} ${person}, ${page})`);
    mons.push([name, Number(plain(level))]);
  }
  const trainer = { name: [plain(cls), plain(person)].filter(Boolean).join(" "), mons };
  if (/double battle/i.test(money ?? "")) trainer.note = "Double battle";
  return trainer;
}

export default function build(areas) {
  if (!existsSync(WIKI)) return null;
  const species = JSON.parse(readFileSync("src/data/species.json", "utf8"));
  const speciesNames = new Map(species.map((s) => [key(s), s]));
  const areaByKey = new Map(areas.map((a) => [key(a.name), a.name]));

  const maps = [];
  for (const file of readdirSync(WIKI).filter((f) => f.endsWith(".txt")).sort()) {
    const page = file.replace(/\.txt$/, "").replace(/_/g, " ");
    const title = page.replace(/^Sinnoh /, "").replace(/ \(Sinnoh\)$/, "");
    const own = areaByKey.get(key(title)) ?? areaByKey.get(key(`Sea ${title}`));
    const area = own ?? TOWNS[page];

    const stack = [];
    let rematch = false;
    /** sub-place → trainers, in page order */
    const found = new Map();
    for (const line of readFileSync(WIKI + file, "utf8").split("\n")) {
      const heading = line.match(/^(={2,6})\s*(.*?)\s*\1\s*$/);
      if (heading) {
        stack.length = heading[1].length - 2;
        stack[heading[1].length - 2] = plain(heading[2]);
        continue;
      }
      if (!stack.includes("Trainers")) continue;
      if (/^\{\{trainerheader/i.test(line)) rematch = false;
      if (/^\{\{Trainerdiv\|[^}]*Rematch/i.test(line)) rematch = true;
      const entry = line.match(/^\{\{Trainerentry\|(.*)\}\}\s*$/i);
      if (!entry || rematch) continue;
      const parts = splitParts(entry[1]);
      if (!parts.some((p) => /^game\s*=\s*BDSP$/i.test(p))) continue;
      if (!area) throw new Error(`bdsp: no area for ${page}`);
      const sub = stack.slice(stack.indexOf("Trainers") + 1).filter((t) => t && !GAME_HEADING.test(t)).join(" ");
      const trainers = found.get(sub) ?? found.set(sub, []).get(sub);
      trainers.push(trainerEntry(parts, speciesNames, page));
    }
    for (const [sub, trainers] of found) {
      const name = own ? sub : [title, sub].filter(Boolean).join(" ");
      maps.push({ place: name ? [name, area] : area, trainers, items: [] });
    }
  }
  return maps;
}
