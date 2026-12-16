// Builds Run & Bun's encounters (src/data/encounters/run-and-bun.json) from dekzeh's official
// "Pokémon Locations" sheet, which has every area's grass, fishing, surfing, Rock Smash and
// underwater Pokémon with levels and chances, in story order.
//
//   data-source/hacks/run-and-bun/locations.xlsx   (git-ignored; see CREDITS.md)
//
// The sheet doesn't list the starters, so they come from nuzlocke.app's list (scripts/build-app-hacks.mjs
// is where the other hacks get theirs). Without the file, this keeps nuzlocke.app's areas.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { readXlsx } from "./xlsx-text.mjs";

const SHEET = "data-source/hacks/run-and-bun/locations.xlsx";
const OUT = "src/data/encounters/run-and-bun.json";

if (!existsSync(SHEET)) {
  console.log("run-and-bun.json: no Locations sheet, keeping nuzlocke.app's areas");
  process.exit(0);
}

const species = new Set(JSON.parse(readFileSync("src/data/species.json", "utf8")));
const book = readXlsx(SHEET);
const slug = (name) => name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// The sheet's methods → ours (see METHOD_LABELS in src/data/encounterData.ts)
const METHODS = { Land: "walk", Fishing: "fishing", Surf: "surf", "Rock Smash": "rock-smash", Underwater: "seaweed", Other: "static" };

// Places split into parts in the sheet, which are one Nuzlocke area: [pattern, area name]
const PLACES = [
  [/^Granite Cave\b|^Steven's Room$/, "Granite Cave"],
  [/^Mirage Tower\b/, "Mirage Tower"],
  [/^Meteor Falls\b/, "Meteor Falls"],
  [/^New Mauville\b/, "New Mauville"],
  [/^Abandoned Ship\b/, "Abandoned Ship"],
  [/^Safari Zone\b/, "Safari Zone"],
  [/^Mt\. Pyre\b/, "Mt. Pyre"],
  [/^Magma Hideout\b/, "Team Magma Hideout"],
  [/^Aqua Hideout\b/, "Team Aqua Hideout"],
  [/^Shoal Cave\b/, "Shoal Cave"],
  [/^Seafloor Cavern\b/, "Seafloor Cavern"],
  [/^Cave of Origin\b/, "Cave of Origin"],
  [/^Sky Pillar\b/, "Sky Pillar"],
  [/^Victory Road\b/, "Victory Road"],
];
/** "Granite Cave B1F" → ["Granite Cave", "B1F"]; "Safari Zone (South)" → ["Safari Zone", "South"] */
function placeOf(column) {
  const rule = PLACES.find(([re]) => re.test(column));
  if (!rule) return [column, undefined];
  const part = column === rule[1] ? "" : column.replace(rule[0], "").replace(/^[\s(]+|[\s)]+$/g, "") || column;
  return [rule[1], part || undefined];
}

// Typos in the sheet
const TYPOS = { Rowlett: "Rowlet", Cyndaquill: "Cyndaquil", "Hakomo-o": "Hakamo-o", "Nidoran-F": "Nidoran♀", "Nidoran-M": "Nidoran♂" };
const REGIONS = { A: "Alolan", G: "Galarian", H: "Hisuian" };
const SEASONS = { S: "Summer", A: "Autumn", W: "Winter" };
const FORMS = { BS: "Blue-Striped", "Low-Key": "Low Key" };
const plain = (s) => s.replace(/[’']/g, "'");
const SPECIES = new Map([...species].map((s) => [plain(s), s]));

/** "Static Voltorb-H" → { species: "Voltorb", note: "Hisuian form", method: "static" } */
function parseName(raw) {
  let name = raw.trim();
  let method;
  const prefix = name.match(/^(Static|Gift)\s+/);
  if (prefix) {
    method = prefix[1] === "Gift" ? "gift" : "static";
    name = name.slice(prefix[0].length);
  }
  name = TYPOS[name] ?? name;
  if (SPECIES.has(plain(name))) return { species: SPECIES.get(plain(name)), method };
  // Longest species name the cell starts with, then its form
  const base = [...SPECIES.keys()].filter((s) => plain(name).startsWith(s + "-")).sort((a, b) => b.length - a.length)[0];
  if (!base) throw new Error(`Run & Bun: unknown species "${raw}"`);
  const suffix = name.slice(base.length + 1);
  const seasonal = /^(Deerling|Sawsbuck)$/.test(base);
  const form = (seasonal ? SEASONS[suffix] : REGIONS[suffix]) ?? FORMS[suffix] ?? suffix.replace(/-/g, " ");
  return { species: SPECIES.get(base), method, note: `${form} form` };
}

/** "2-3", "5", "5.0", or a date Excel made of "2-3" → [min, max] */
function levels(text) {
  if (!text) return [];
  if (/^\d{5}(\.0)?$/.test(text)) {
    // A spreadsheet date: day and month were the range ("2-3" became 2 March)
    const date = new Date(Date.UTC(1899, 11, 30) + Number(text) * 864e5);
    return [date.getUTCDate(), date.getUTCMonth() + 1];
  }
  const [min, max = min] = text.split("-").map(Number);
  return [min, max];
}
/** "20%" or "0.2" → 20 */
const percent = (text) => (text?.endsWith("%") ? Number(text.slice(0, -1)) : Math.round(Number(text) * 1000) / 10);

const areas = new Map(); // area name → { name, encounters }
function add(place, encounter) {
  const [name, subArea] = placeOf(place);
  if (!areas.has(name)) areas.set(name, { id: slug(name), name, encounters: [] });
  const list = areas.get(name).encounters;
  // The same Pokémon in several slots of one method: one entry, chances added up
  const same = list.find((e) => e.species === encounter.species && e.method === encounter.method && e.note === encounter.note && e.subArea === subArea);
  if (same) {
    same.minLevel = Math.min(same.minLevel ?? Infinity, encounter.minLevel ?? Infinity);
    same.maxLevel = Math.max(same.maxLevel ?? 0, encounter.maxLevel ?? 0);
    if (encounter.rate !== undefined) same.rate = Math.round(((same.rate ?? 0) + encounter.rate) * 10) / 10;
    return;
  }
  list.push({ ...encounter, ...(subArea && { subArea }) });
}

/** One encounter-table sheet: row 1 has the places (every other column), then blocks per method */
function readTables(rows) {
  const places = rows[1];
  // Areas in the sheet's order (its story order), before any rows add to them
  for (const place of places) {
    const [name] = place ? placeOf(place) : [];
    if (name && !areas.has(name)) areas.set(name, { id: slug(name), name, encounters: [] });
  }
  let method;
  for (let r = 3; r < rows.length; r++) {
    const row = rows[r];
    if (!row?.length) continue;
    if (row[0]) method = METHODS[row[0]] ?? method;
    for (let c = 2; c < places.length; c += 2) {
      const place = places[c];
      const name = row[c + 1];
      if (!place || !name) continue;
      const parsed = parseName(name);
      const [minLevel, maxLevel] = levels(row[c]);
      const fixed = parsed.method; // gifts and static encounters aren't random
      add(place, {
        species: parsed.species,
        method: fixed ?? method,
        ...(minLevel && { minLevel, maxLevel }),
        ...(!fixed && row[1] && { rate: percent(row[1]) }),
        ...(parsed.note && { note: parsed.note }),
      });
    }
  }
}

readTables(book.get("Encounter Tables"));
readTables(book.get("Underwater Encounter Tables"));

// The "Other" tab's gifts that aren't in the tables: Lavaridge's egg
const lavaridge = areas.get("Lavaridge Town") ?? { id: "lavaridge-town", name: "Lavaridge Town", encounters: [] };
for (const starter of ["Treecko", "Torchic", "Mudkip"]) lavaridge.encounters.push({ species: starter, method: "gift-egg", note: "One of the three, at random" });
if (!areas.has("Lavaridge Town")) {
  // After Jagged Pass, where the sheet would have it
  const order = [...areas.entries()];
  const at = order.findIndex(([n]) => n === "Jagged Pass") + 1;
  order.splice(at, 0, ["Lavaridge Town", lavaridge]);
  areas.clear();
  for (const [n, a] of order) areas.set(n, a);
}

// The starters, from nuzlocke.app
const routes = JSON.parse(readFileSync("data-source/nuzlocke-app/routes.json", "utf8"));
const starters = routes.emrunbun.find((e) => e.name === "Starter")?.encounters ?? [];
const starterArea = { id: "starter", name: "Starter", encounters: starters.map((id) => ({ species: id[0].toUpperCase() + id.slice(1), method: "gift", minLevel: 5, maxLevel: 5 })) };

const data = {
  source: "dekzeh's Pokémon Locations sheet (https://docs.google.com/spreadsheets/d/1Nxg2u7jMSntjBAyUbKks8BAS0CHjltygKDvrjRpejxU)",
  areas: [starterArea, ...[...areas.values()].filter((a) => a.encounters.length)],
};
writeFileSync(OUT, JSON.stringify(data) + "\n");
console.log(`run-and-bun.json: ${data.areas.length} areas, ${data.areas.reduce((n, a) => n + a.encounters.length, 0)} encounters`);
