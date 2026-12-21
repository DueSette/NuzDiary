// X and Y's regular trainers and items for the roadmap.
//
// There is no Gen 6 decompilation, so these come from Bulbapedia's Kalos location pages, kept as
// wikitext in data-source/bulbapedia/xy/<page>.txt ("Poké Ball Factory" → Poke_Ball_Factory.txt) (fetched through the MediaWiki API's
// action=parse&prop=wikitext; see the PAGES list below for the titles). Only facts are taken:
// each {{Trainerentry}} of a page's "Trainers" section (class, name, Pokémon and levels) and each
// {{Itemlist}} of its "Items" section (the item, whether it's hidden or a gift, and in which
// version). Named characters' {{Party}} boxes (rivals, leaders, Team Flare's bosses) are left
// out: the roadmap has them as milestones.
//
// Places the roadmap has no area for (towns without wild Pokémon, gyms, Lysandre Labs...) are
// shown with the area the story reaches them from; a Gym goes where the roadmap puts its leader.
// (A sub-place whose name starts with an area's goes in that area: Shalour Gym in Shalour City.
// So Lumiose Gym is shown by its building's name, Prism Tower, to go with Clemont on Route 13.)
//
// Gaps: the trainers that Bulbapedia lists on pages of their own (Lysandre Café, Lumiose's
// restaurants, the Lumi Cab, Looker Bureau, Battle Château, Inver's battles) aren't here, nor
// the items from berry trees in battle, Rock Smash, trash cans and the Lost Hotel's guests.

import { existsSync, readFileSync } from "node:fs";

export const games = ["x", "y"];

const DIR = "data-source/bulbapedia/xy/";
const key = (text) => text.replace(/é/g, "e").toLowerCase().replace(/[^a-z0-9]/g, "");

// [page, where it goes]: an area's name; { area } for a place shown inside that area; { leader }
// for a Gym, shown where the roadmap has that leader's battle. In story order: within an area,
// things are listed in this order.
const PAGES = [
  ["Vaniville Town", { area: "Route 2" }],
  ["Aquacorde Town", { area: "Route 2" }],
  ["Kalos Route 2", "Route 2"],
  ["Santalune Forest", "Santalune Forest"],
  ["Santalune City", { leader: "Viola" }],
  ["Santalune Gym", { leader: "Viola" }],
  ["Kalos Route 3", "Route 3"],
  ["Kalos Route 22", "Route 22"],
  ["Kalos Route 4", "Route 4"],
  ["Lumiose City", "Lumiose City"],
  ["Kalos Route 5", "Route 5"],
  ["Camphrier Town", { area: "Route 5" }],
  ["Kalos Route 6", "Route 6"],
  ["Parfum Palace", "Parfum Palace"],
  ["Kalos Route 7", "Route 7"],
  ["Connecting Cave", "Connecting Cave"],
  ["Kalos Route 8", "Route 8"],
  ["Ambrette Town", "Ambrette Town"],
  ["Kalos Route 9", "Route 9"],
  ["Glittering Cave", "Glittering Cave"],
  ["Cyllage City", "Cyllage City"],
  ["Cyllage Gym", { leader: "Grant" }],
  ["Kalos Route 10", "Route 10"],
  ["Geosenge Town", { area: "Route 10" }],
  ["Kalos Route 11", "Route 11"],
  ["Reflection Cave", "Reflection Cave"],
  ["Shalour City", "Shalour City"],
  ["Tower of Mastery", "Tower of Mastery"],
  ["Shalour Gym", { area: "Shalour City" }],
  ["Kalos Route 12", "Route 12"],
  ["Azure Bay", "Azure Bay"],
  ["Coumarine City", { leader: "Ramos" }],
  ["Coumarine Gym", { leader: "Ramos" }],
  ["Kalos Route 13", "Route 13"],
  ["Lumiose Gym", { leader: "Clemont", name: "Prism Tower" }],
  ["Kalos Route 14", "Route 14"],
  ["Laverre City", "Laverre City"],
  ["Laverre Gym", { leader: "Valerie" }],
  ["Poké Ball Factory", { area: "Laverre City" }],
  ["Kalos Route 15", "Route 15"],
  ["Lost Hotel", "Lost Hotel"],
  ["Kalos Route 16", "Route 16"],
  ["Dendemille Town", { area: "Route 16" }],
  ["Frost Cavern", "Frost Cavern"],
  ["Kalos Route 17", "Route 17"],
  ["Anistar City", { leader: "Olympia" }],
  ["Anistar Gym", { leader: "Olympia" }],
  ["Lysandre Labs", { area: "Route 17" }],
  ["Team Flare Secret HQ", "Team Flare Secret HQ"],
  ["Kalos Route 18", "Route 18"],
  ["Terminus Cave", "Terminus Cave"],
  ["Couriway Town", "Couriway Town"],
  ["Kalos Route 19", "Route 19"],
  ["Snowbelle City", { area: "Route 19" }],
  ["Kalos Route 20", "Route 20"],
  ["Pokémon Village", "Pokémon Village"],
  ["Snowbelle Gym", { leader: "Wulfric" }],
  ["Kalos Route 21", "Route 21"],
  ["Victory Road (Kalos)", "Victory Road"],
  ["Pokémon League (Kalos)", { area: "Victory Road" }],
  ["Kiloude City", { area: "Friend Safari" }],
  ["Friend Safari", "Friend Safari"],
  ["Sea Spirit's Den", "Sea Spirit’s Den"],
];
/** The file a page was saved as */
const fileOf = (page) => `${DIR}${page.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_")}.txt`;

// Item sections that aren't items lying around or given: random finds and the like.
const SKIP_ITEMS = /natural objects|rock smash|hotel guest|trash can|inver/i;
// Sub-sections that name a game, not a place.
const GAME_HEADING = /^Pokémon (X and Y|Legends)/;
// Sub-places reached only after the Hall of Fame.
const POST_GAME = /hidden floor|post.hall of fame/i;

// ---------- Wikitext ----------

/** Every {{name|...}} template in text (name matched case-insensitively), with its top-level parts. */
function templates(text, name) {
  const found = [];
  const re = new RegExp(`\\{\\{\\s*${name}\\s*\\|`, "gi");
  for (let m; (m = re.exec(text)); ) {
    let depth = 0;
    let start = m.index + m[0].length;
    let i = start;
    const parts = [];
    for (; i < text.length; i++) {
      const two = text.slice(i, i + 2);
      if (two === "{{" || two === "[[") { depth++; i++; continue; }
      if (two === "}}" || two === "]]") {
        if (depth === 0 && two === "}}") break;
        depth--; i++; continue;
      }
      if (text[i] === "|" && depth === 0) { parts.push(text.slice(start, i)); start = i + 1; }
    }
    parts.push(text.slice(start, i));
    found.push({ at: m.index, parts: parts.map((p) => p.trim()) });
    re.lastIndex = i;
  }
  return found;
}

/** Wikitext → plain text: links and simple templates to their shown text. */
function plain(text) {
  let t = text;
  for (let n = 0; n < 5; n++) {
    t = t
      .replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, "$1")
      .replace(/\{\{(?:sup\/\d+|-|!)[^{}]*\}\}/gi, "")
      .replace(/\{\{[^{}|]*\|(?:[^{}|]*\|)*([^{}|]*)\}\}/g, "$1");
  }
  return t.replace(/<[^>]+>/g, " ").replace(/'''?/g, "").replace(/\s+/g, " ").trim();
}

/** The sections of a page: [{ level, title, body }] in order (body without sub-sections). */
function sections(text) {
  const out = [];
  const re = /^(={2,5})\s*(.*?)\s*\1\s*$/gm;
  let last = { level: 1, title: "", start: 0 };
  for (let m; (m = re.exec(text)); ) {
    out.push({ ...last, body: text.slice(last.start, m.index) });
    last = { level: m[1].length, title: plain(m[2]), start: m.index + m[0].length };
  }
  out.push({ ...last, body: text.slice(last.start) });
  return out;
}

/**
 * The parts of every section of this title ("Trainers", "Items"), at any level (the Gym pages
 * keep theirs under "Pokémon X and Y"), leaving out those under another game's heading:
 * [{ path: [sub-headings below it], body }]
 */
function sectionParts(text, title) {
  const parts = [];
  const stack = []; // the headings above the current section, by level
  let at = null; // the level of the section of this title we're in
  for (const s of sections(text)) {
    if (at !== null && s.level <= at) at = null;
    stack.length = Math.max(0, s.level - 2);
    if (at === null && s.title === title && !stack.some((h) => /^Pokémon (?!X and Y)/.test(h ?? ""))) at = s.level;
    stack[s.level - 2] = s.title;
    if (at === null) continue;
    parts.push({ path: stack.slice(at - 1).filter(Boolean), body: s.body });
  }
  return parts;
}

// ---------- Trainers and items ----------

/**
 * {{Trainerentry|sprite|class|name|money|count|dex|species|gender|level|item|dex|species...}},
 * with named parameters (game=, 36=...) anywhere among them.
 */
function trainerEntry(parts, speciesNames) {
  const positional = parts.filter((p) => !/^[\w ]+=/.test(p));
  const [, cls, person, money, count] = positional;
  const mons = [];
  for (let n = 0; n < Number(count); n++) {
    const [, species, , level] = positional.slice(5 + n * 5, 10 + n * 5);
    const name = plain(species ?? "");
    if (!speciesNames.has(key(name))) throw new Error(`x-y: unknown species "${species}" (${cls} ${person})`);
    mons.push([speciesNames.get(key(name)), Number(level)]);
  }
  const name = [plain(cls), plain(person)].filter(Boolean).join(" ");
  const trainer = { name, mons };
  if (/Double Battle/i.test(money ?? "")) trainer.note = "Double battle";
  return trainer;
}

/** {{Itemlist|item|where|X=yes|y=yes|display=...}} → an item, or null when not in this game. */
function itemEntry(parts, gameId) {
  const named = Object.fromEntries(parts.filter((p) => /^\w+=/.test(p)).map((p) => [p.split("=")[0].toLowerCase(), p.slice(p.indexOf("=") + 1).trim()]));
  if (named[gameId] !== "yes") return null;
  const [item, where = ""] = parts.filter((p) => !/^\w+=/.test(p));
  if (!item || item === "None") return null;
  // TMs and HMs are named by type ("TM Psychic VI"): their number is in the display text.
  const machine = (named.display ?? "").match(/\{\{\s*(TM|HM)\s*\|\s*(\d+)/i);
  const name = machine ? `${machine[1].toUpperCase()}${machine[2].padStart(2, "0")}` : plain(named.display ?? item).replace(/\s*×\s*\d+$/, "");
  const text = plain(where);
  const hidden = /\(hidden\b/i.test(where) || /''\(hidden/i.test(where);
  // "From a Hex Maniac...", "B1F, gift from Tierno", "Balcony: from the Butler", "Reward for defeating Olympia"
  const gift = !hidden && (/(^|[:,*]\s*)(gift )?from\b/i.test(text) || /\b(gift|reward for|automatically obtained)\b/i.test(text));
  const sold = /\bsold by\b/i.test(text);
  const note = gift ? "Gift" : sold ? "Bought" : null;
  return { name, ...(hidden ? { hidden: true } : {}), ...(note ? { note } : {}) };
}

export default function build(areas, gameId) {
  if (!PAGES.every(([page]) => existsSync(fileOf(page)))) return null;
  const species = JSON.parse(readFileSync("src/data/species.json", "utf8"));
  const speciesNames = new Map(species.map((s) => [key(s), s]));
  const areaName = new Map(areas.map((a) => [a.id, a.name]));
  const { milestones } = JSON.parse(readFileSync(`src/data/milestones/${gameId}.json`, "utf8"));
  const leaderArea = (leader) => areaName.get(milestones.find((m) => m.kind === "gym-leader" && m.name === leader)?.afterArea);

  const maps = [];
  for (const [page, where] of PAGES) {
    const text = readFileSync(fileOf(page), "utf8");
    const title = where.name ?? page.replace(/^Kalos /, "").replace(/ \(Kalos\)$/, "");
    const area = typeof where === "string" ? where : where.area ?? leaderArea(where.leader);
    if (!area) throw new Error(`x-y: no area for ${page}`);
    /** The place to show a part of the page at: the area, or [sub-place, area] */
    const placeOf = (path) => {
      const sub = path.filter((p) => !GAME_HEADING.test(p) && !/^(Pre|Post).Hall of Fame$/i.test(p)).pop();
      if (typeof where === "string") return sub ? [sub, area] : area;
      return [sub && !/^(B?\d+F?|Outside|Inside)$/i.test(sub) ? `${title} ${sub}` : title, area];
    };

    for (const { path, body } of sectionParts(text, "Trainers")) {
      // Only X and Y's own trainers (Legends: Z-A's are in sections of their own)
      if (path.some((p) => /^Pokémon (?!X and Y)/.test(p))) continue;
      const trainers = templates(body, "Trainerentry")
        .filter(({ parts }) => parts.some((p) => /^game\s*=\s*6$/.test(p)))
        .map(({ parts }) => trainerEntry(parts, speciesNames))
        .map((t) => (POST_GAME.test(path.join(" ")) ? { ...t, note: [t.note, "Post-game"].filter(Boolean).join(" · ") } : t));
      if (trainers.length) maps.push({ place: placeOf(path), trainers, items: [] });
    }

    for (const { path, body } of sectionParts(text, "Items")) {
      if (path.some((p) => SKIP_ITEMS.test(p) || /^Pokémon (?!X and Y)/.test(p))) continue;
      const items = templates(body, "Itemlist")
        .map(({ parts }) => itemEntry(parts, gameId))
        .filter(Boolean)
        .map((item) => (POST_GAME.test(path.join(" ")) ? { ...item, note: [item.note, "Post-game"].filter(Boolean).join(" · ") } : item));
      if (items.length) maps.push({ place: placeOf(path), trainers: [], items });
    }
  }
  return maps;
}
