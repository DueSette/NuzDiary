// Sword and Shield's regular trainers for the roadmap.
//
// From Bulbapedia's Galar location and Stadium pages, kept as wikitext in
// data-source/bulbapedia/swsh/<page>.txt ("Galar Mine No. 2" → Galar_Mine_No._2.txt), fetched
// one at a time through the MediaWiki API:
//   https://bulbapedia.bulbagarden.net/w/api.php?action=parse&page=<title>&prop=wikitext&format=json&formatversion=2&redirects=1
// (the PAGES below). Only facts are taken: each {{Trainerentry}} marked game=8 (class, name,
// Pokémon and levels). A Stadium's Gym trainers under "Pokémon Sword" or "Pokémon Shield" only
// go to that version. Named characters' {{Party}} boxes (Hop, Bede, Marnie, the leaders, Team
// Yell's and Macro Cosmos's bosses) are left out: the roadmap has them as milestones.
//
// Post-game trainers (Sordward and Shielbert, Wyndon's Macro Cosmos employee after the Champion
// Cup) are left out. Gaps: items; the Wild Area's breeder (a rematch that grows with the
// player); the Battle Café; the Isle of Armor and Crown Tundra.

import { existsSync, readFileSync } from "node:fs";

export const games = ["sword", "shield"];

const DIR = "data-source/bulbapedia/swsh/";
const key = (text) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

// [page, where it goes]: an area's name; { area } for a place shown inside that area; { leader }
// for a Stadium (and Spikemuth, whose Gym is the town), shown where the roadmap has that
// leader's battle, by leader name (Sword's, Shield's).
const PAGES = [
  ["Galar Route 2", "Route 2"],
  ["Motostoke", "Motostoke"],
  ["Galar Route 3", "Route 3"],
  ["Galar Mine", "Galar Mine"],
  ["Galar Route 4", "Route 4"],
  ["Turffield Stadium", { leader: ["Milo"] }],
  ["Galar Route 5", "Route 5"],
  ["Hulbury Stadium", { leader: ["Nessa"] }],
  ["Galar Mine No. 2", "Galar Mine No. 2"],
  ["Motostoke Outskirts", "Motostoke Outskirts"],
  ["Motostoke Stadium", { leader: ["Kabu"] }],
  ["Hammerlocke", { area: "Hammerlocke Hills" }],
  ["Galar Route 6", "Route 6"],
  ["Stow-on-Side Stadium", { leader: ["Bea", "Allister"] }],
  ["Glimwood Tangle", "Glimwood Tangle"],
  ["Ballonlea", { leader: ["Opal"] }],
  ["Ballonlea Stadium", { leader: ["Opal"] }],
  ["Galar Route 7", "Route 7"],
  ["Galar Route 8", "Route 8"],
  ["Circhester Stadium", { leader: ["Gordie", "Melony"] }],
  ["Galar Route 9", "Route 9"],
  ["Spikemuth", { leader: ["Piers"] }],
  ["Hammerlocke Stadium", { leader: ["Raihan"] }],
  ["Galar Route 10", "Route 10"],
  ["Wyndon", { area: "Route 10" }],
  ["Rose Tower", { area: "Route 10" }],
  ["Energy Plant", "Energy Plant"],
];
const fileOf = (page) => `${DIR}${page.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_")}.txt`;
// Sections whose trainers aren't on the way: rematches, the café, the post-game
const SKIP = /battle café|sordward|shielbert|rematch|post.game|in the spin-off|in the manga|in animation/i;
// Captions (";After …") that put the trainers below them after the Champion Cup
const POST_GAME_CAPTION = /champion cup|after becoming .*champion/i;
const VERSION = { sword: /^Pokémon Sword$/, shield: /^Pokémon Shield$/ };

/** Wikitext → plain text */
const plain = (text) =>
  text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\{\{tt\|([^|{}]*)\|[^{}]*\}\}/gi, "$1")
    .replace(/\{\{[^{}|]*\|(?:[^{}|]*\|)*([^{}|]*)\}\}/g, "$1")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, "$1")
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

const DEX = /^\d{3,4}[A-Z]*$/;
/**
 * {{Trainerentry|sprite|class|name|money|count|dex|species|gender|level|item|dex...}} with named
 * parameters anywhere. The last Pokémon's item is sometimes left out, so each Pokémon starts
 * at the next Pokédex number.
 */
function trainerEntry(parts, speciesNames, page) {
  const positional = parts.filter((p) => !/^[\w ]+=/.test(p));
  const [, cls, person, money, count] = positional;
  const rest = positional.slice(5);
  const mons = [];
  for (let i = 0; i < rest.length && mons.length < Number(count); ) {
    if (!DEX.test(rest[i])) { i++; continue; }
    const [, species, , level] = rest.slice(i, i + 4);
    const name = speciesNames.get(key(plain(species ?? "")));
    if (!name) throw new Error(`sword-shield: unknown species "${species}" (${cls} ${person}, ${page})`);
    mons.push([name, Number(plain(level))]);
    i += 4;
  }
  const trainer = { name: [plain(cls), plain(person)].filter(Boolean).join(" "), mons };
  if (/double battle|for both/i.test(money ?? "")) trainer.note = "Double battle";
  return trainer;
}

export default function build(areas, gameId) {
  if (!PAGES.every(([page]) => existsSync(fileOf(page)))) return null;
  const species = JSON.parse(readFileSync("src/data/species.json", "utf8"));
  const speciesNames = new Map(species.map((s) => [key(s), s]));
  const areaName = new Map(areas.map((a) => [a.id, a.name]));
  const { milestones } = JSON.parse(readFileSync(`src/data/milestones/${gameId}.json`, "utf8"));
  const leaderArea = (names) =>
    areaName.get(milestones.find((m) => m.kind === "gym-leader" && names.includes(m.name))?.afterArea);
  const other = gameId === "sword" ? VERSION.shield : VERSION.sword;

  const maps = [];
  for (const [page, where] of PAGES) {
    const title = page.replace(/^Galar /, "");
    const area = typeof where === "string" ? where : where.area ?? leaderArea(where.leader);
    if (!area || ![...areaName.values()].includes(area)) throw new Error(`sword-shield: no area for ${page}`);
    const stack = [];
    let postGame = false;
    /** sub-place → trainers, in page order */
    const found = new Map();
    for (const line of readFileSync(fileOf(page), "utf8").split("\n")) {
      const heading = line.match(/^(={2,6})\s*(.*?)\s*\1\s*$/);
      if (heading) {
        stack.length = heading[1].length - 2;
        stack[heading[1].length - 2] = plain(heading[2]);
        postGame = false;
        continue;
      }
      if (line.startsWith(";")) postGame = POST_GAME_CAPTION.test(line);
      const entry = line.match(/^\{\{Trainerentry\|(.*)\}\}\s*$/i);
      if (!entry || postGame || stack.some((h) => h && (SKIP.test(h) || other.test(h)))) continue;
      const parts = splitParts(entry[1]);
      if (!parts.some((p) => /^game\s*=\s*8$/.test(p))) continue;
      // The heading that names the place: not "Trainers", a game's name or the Gym's sections
      const sub = stack.filter((h) => h && !/^(Trainers|In the core series games|Gym Challenge|Gym mission|Pokémon (Sword|Shield))$/.test(h)).pop() ?? "";
      const trainers = found.get(sub) ?? found.set(sub, []).get(sub);
      trainers.push(trainerEntry(parts, speciesNames, page));
    }
    for (const [sub, trainers] of found) {
      const own = typeof where === "string";
      const name = own ? (sub && sub !== `${title} proper` ? sub : "") : [title, sub].filter(Boolean).join(" ");
      maps.push({ place: name ? [name, area] : area, trainers, items: [] });
    }
  }
  return maps;
}
