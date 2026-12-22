// Builds Brilliant Diamond and Shining Pearl's wild Pokémon from Bulbapedia's Sinnoh location
// pages: their wikitext, saved in data-source/bulbapedia/dp (see scripts/area-details/diamond-pearl.mjs
// for how they're fetched). PokéAPI has no encounters for these games. Only facts are taken:
// each {{Catch/entrybdsp}} row of a page's "Generation VIII" table (species, which version,
// how, levels, and the morning/day/night chances).
//
// Areas use Diamond/Pearl's ids and story order (src/data/encounters/diamond.json), so the
// roadmap and battles line up with theirs. Gaps: the Grand Underground and Ramanas Park have no
// saved page, honey trees are on a page of their own, and in-game trades are left out (as for the
// other games).
//
//   node scripts/build-bdsp.mjs   # after build-encounters.mjs (it reads diamond.json)

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const WIKI = "data-source/bulbapedia/dp/";
const OUT = "src/data/encounters/";
const GAMES = [["brilliantdiamond", 0], ["shiningpearl", 1]]; // game id, its yes/no column
const STARTERS = ["Turtwig", "Chimchar", "Piplup"];
const SAVE_BONUSES = ["Mew", "Jirachi"];

if (!existsSync(WIKI)) {
  console.log("build-bdsp: no Bulbapedia pages in data-source/bulbapedia/dp, skipped");
  process.exit(0);
}

const key = (text) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const species = JSON.parse(readFileSync("src/data/species.json", "utf8"));
const speciesByKey = new Map(species.map((s) => [key(s), s]));
const diamond = JSON.parse(readFileSync(`${OUT}diamond.json`, "utf8")).areas.filter((a) => a.id !== "starter");

/** "Sinnoh_Route_220.txt" → the Diamond area it is, by name ("Sea Route 220"), or a new one */
function areaOf(file) {
  const title = file.replace(/\.txt$/, "").replace(/_/g, " ").replace(/^Sinnoh /, "").replace(/ \(Sinnoh\)$/, "");
  const found = diamond.find((a) => key(a.name) === key(title) || key(a.name) === key(`Sea ${title}`));
  return found ? { id: found.id, name: found.name } : { id: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name: title };
}

/** A template's top-level parts: "a|{{tt|b|c}}|d" → ["a", "{{tt|b|c}}", "d"] */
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

/** Wikitext → plain text: "{{tt|One|After receiving the National Pokédex}}" → its explanation */
const plain = (text) =>
  text
    .replace(/\{\{tt\|[^|{}]*\|([^{}]*)\}\}/gi, "$1")
    .replace(/\{\{[^{}|]*\|(?:[^{}|]*\|)*([^{}|]*)\}\}/g, "$1")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, "$1")
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Bulbapedia's way of finding → [method, note]
const METHODS = {
  grass: ["walk"], cave: ["walk"], building: ["walk"],
  surf: ["surf"], "fish old": ["old-rod"], "fish good": ["good-rod"], "fish super": ["super-rod"],
  swarm: ["walk", "Swarm"], "poké radar": ["walk", "Poké Radar"],
  gift: ["gift"], egg: ["gift-egg"],
  backlot: ["walk", "Changes daily (Mr. Backlot)"],
};
const FLOOR = /^(B?\d+F)$/;

/**
 * The rows of a page's Generation VIII tables: { sub, div, parts }. Pages nest them differently
 * ("Pokémon > Generation VIII > B1F", "Pokémon > Interior > Generation VIII"): the sub-area is
 * whatever headings sit below "Pokémon" besides the generation's.
 */
function bdspRows(text) {
  const rows = [];
  const stack = []; // heading titles by level
  let div = "";
  for (const line of text.split("\n")) {
    const heading = line.match(/^(={2,6})\s*(.*?)\s*\1\s*$/);
    if (heading) {
      stack.length = heading[1].length - 2;
      stack[heading[1].length - 2] = plain(heading[2]);
      div = "";
      continue;
    }
    if (!stack.includes("Generation VIII")) continue;
    const below = stack.slice(stack.indexOf("Pokémon") + 1).filter((t) => t && !/^(Generation |Pokémon |Brilliant Diamond)/.test(t));
    const sub = below.join(" ");
    const divMatch = line.match(/^\{\{[Cc]atch\/div\|[^|]*\|(.*)\}\}\s*$/);
    if (divMatch) { div = plain(divMatch[1]); continue; }
    const entry = line.match(/^\{\{[Cc]atch\/entrybdsp\|(.*)\}\}\s*$/);
    if (entry) rows.push({ sub, div, parts: splitParts(entry[1]) });
  }
  return rows;
}

const percent = (text) => Number((plain(text ?? "").match(/(\d+(?:\.\d+)?)%/) ?? [])[1] ?? 0);

const unknown = new Set();
for (const [gameId, column] of GAMES) {
  /** area id → { id, name, encounters: Map(key → encounter) } */
  const areas = new Map();
  for (const file of readdirSync(WIKI).filter((f) => f.endsWith(".txt")).sort()) {
    const area = areaOf(file);
    for (const { sub, div, parts } of bdspRows(readFileSync(WIKI + file, "utf8"))) {
      const named = Object.fromEntries(parts.filter((p) => /^\w+=/.test(p)).map((p) => [p.slice(0, p.indexOf("=")), p.slice(p.indexOf("=") + 1)]));
      const [dex, name, ...rest] = parts.filter((p) => !/^\w+=/.test(p));
      const [inBD, inSP, how, levels, ...times] = rest;
      if ([inBD, inSP][column] !== "yes") continue;
      const speciesName = speciesByKey.get(key(plain(name)));
      if (!speciesName) { unknown.add(name); continue; }
      const howKey = plain(how).toLowerCase();
      if (howKey === "trade") continue;
      const [method, methodNote] = FLOOR.test(plain(how)) ? ["walk"] : METHODS[howKey] ?? [];
      if (!method) { unknown.add(`method ${how} (${file})`); continue; }
      if (method === "gift" && STARTERS.includes(speciesName)) continue;
      // Floaroma Town's Mew and Jirachi are bonuses for Let's Go and Sword/Shield save data
      if (method === "gift" && SAVE_BONUSES.includes(speciesName)) continue;

      const notes = [];
      if (named.form) notes.push(`${plain(named.form)} form`);
      if (methodNote) notes.push(methodNote);
      if (/random squares/i.test(div)) notes.push("Four random tiles");
      if (/unown/i.test(div)) notes.push(`${div} caught`);
      // The time-of-day columns: morning, day, night, or one value for all
      const rates = named.all !== undefined ? [named.all, named.all, named.all] : times.slice(0, 3);
      const allText = named.all && !/%/.test(plain(named.all)) && plain(named.all) !== "One" ? plain(named.all) : "";
      if (allText) notes.push(allText.replace(/^One\s*/, ""));
      const chances = rates.map(percent);
      const subArea = FLOOR.test(plain(how)) ? plain(how) : sub || undefined;

      // "2-4", "5, 7", "24, 26"
      const numbers = plain(levels).match(/\d+/g)?.map(Number) ?? [];
      if (!numbers.length) { unknown.add(`levels "${levels}" (${file})`); continue; }
      const out = areas.get(area.id) ?? { ...area, encounters: new Map() };
      areas.set(area.id, out);
      const note = notes.join(", ") || undefined;
      // One per species, method and sub-area: the table's rows (one per level) add up
      const entryKey = `${speciesName}|${method}|${note}|${subArea}`;
      const entry = out.encounters.get(entryKey) ?? { species: speciesName, ...(subArea && { subArea }), method, minLevel: Infinity, maxLevel: 0, note, chances: [0, 0, 0] };
      out.encounters.set(entryKey, entry);
      entry.minLevel = Math.min(entry.minLevel, ...numbers);
      entry.maxLevel = Math.max(entry.maxLevel, ...numbers);
      chances.forEach((c, i) => (entry.chances[i] += c));
    }
  }
  /** The summed chances → the best one, and the times of day when it isn't every one */
  const finish = ({ chances, ...e }) => {
    const when = ["Morning", "Day", "Night"].filter((_, i) => chances[i] > 0);
    const note = [e.note, when.length && when.length < 3 ? when.join("/") : ""].filter(Boolean).join(", ") || undefined;
    const rate = Math.min(100, Math.max(...chances));
    return { ...e, note, ...(e.method !== "gift" && e.method !== "gift-egg" && rate > 0 && { rate }) };
  };

  // Diamond/Pearl's story order and post-game; places only BDSP's pages have, by lowest level
  const order = diamond.map((a) => a.id);
  const postGame = new Set(diamond.filter((a) => a.postGame).map((a) => a.id));
  const lowest = (a) => Math.min(...[...a.encounters.values()].map((e) => e.minLevel));
  const listed = order.filter((id) => areas.has(id)).map((id) => areas.get(id));
  const extra = [...areas.values()].filter((a) => !order.includes(a.id)).sort((a, b) => lowest(a) - lowest(b));
  const out = {
    gameId,
    source: "Bulbapedia",
    areas: [
      { id: "starter", name: "Starter", encounters: STARTERS.map((s) => ({ species: s, method: "gift", minLevel: 5, maxLevel: 5 })) },
      ...[...listed, ...extra].map((a) => ({
        id: a.id,
        name: a.name,
        ...((postGame.has(a.id) || extra.includes(a)) && { postGame: true }),
        encounters: [...a.encounters.values()].map(finish),
      })),
    ],
  };
  writeFileSync(`${OUT}${gameId}.json`, JSON.stringify(out) + "\n");
  const count = out.areas.reduce((n, a) => n + a.encounters.length, 0);
  console.log(`${gameId}.json: ${out.areas.length} areas, ${count} encounters${extra.length ? ` (not in Diamond's order: ${extra.map((a) => a.id).join(", ")})` : ""}`);
}
if (unknown.size) console.log(`build-bdsp: skipped ${[...unknown].join("; ")}`);
