// Fills in Inclement Emerald's encounters (src/data/encounters/inclement-emerald.json) from the
// hack's own source (github.com/BuffelSaft/pokeemerald): src/data/wild_encounters.json has every
// map's grass, surfing, fishing (by rod), Rock Smash and honey tree Pokémon with their chances.
// Only those facts are used; the repository has no licence.
//
//   data-source/hacks/inclement/wild_encounters.json   (git-ignored; see CREDITS.md)
//
// Run after build-app-hacks.mjs: it keeps nuzlocke.app's areas (their ids are what runs store)
// and story order, and replaces the wild Pokémon of every area the source covers. Gifts and
// static encounters, which aren't in the tables, keep nuzlocke.app's entries.
//
// The levels in the file aren't used: the game picks wild levels from the player's party
// (src/wild_encounter.c, ChooseWildMonLevel: 6 to 3 below the party's median level).

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { regionalForm, speciesName, unknownSpecies } from "./species-names.mjs";

const SOURCE = "data-source/hacks/inclement/wild_encounters.json";
const OUT = "src/data/encounters/inclement-emerald.json";

if (!existsSync(SOURCE)) {
  console.log("inclement-emerald.json: no wild_encounters.json, keeping nuzlocke.app's lists");
  process.exit(0);
}

const data = JSON.parse(readFileSync(OUT, "utf8"));
const groups = JSON.parse(readFileSync(SOURCE, "utf8")).wild_encounter_groups;
const fields = groups.find((g) => g.fields)?.fields ?? [];
const RATES = Object.fromEntries(fields.map((f) => [f.type, f.encounter_rates]));
// pokeemerald's fishing slots: 0–1 Old Rod, 2–4 Good Rod, 5–9 Super Rod
const fishingMethod = (slot) => (slot < 2 ? "old-rod" : slot < 5 ? "good-rod" : "super-rod");
const METHODS = { land_mons: "walk", water_mons: "surf", rock_smash_mons: "rock-smash", honey_mons: "honey-tree" };

// Map names that don't start with their area's id
const MAP_AREAS = { SAFARI_ZONE: "safari-zone", MAGMA_HIDEOUT: "team-magma-hideout", UNDERWATER_ROUTE124: "route-124", UNDERWATER_ROUTE126: "route-126", VERDANTURF_MEADOW: "verdanturf-glade" };
// Places nuzlocke.app's list doesn't have: [map name prefix, id, name, the area it comes after]
const NEW_AREAS = [["SAFARI_ZONE", "safari-zone", "Safari Zone", "route-121"]];
for (const [, id, name, after] of NEW_AREAS) {
  if (data.areas.some((a) => a.id === id)) continue;
  data.areas.splice(data.areas.findIndex((a) => a.id === after) + 1, 0, { id, name, encounters: [] });
}
const slug = (name) => name.toLowerCase().replace(/_/g, "-").replace(/route-?(\d+)/, "route-$1");
const areaIds = data.areas.map((a) => a.id).sort((a, b) => b.length - a.length);

/** "MAP_GRANITE_CAVE_B1F" → ["granite-cave", "B1F"]; null for maps no area covers */
function areaOf(map) {
  const name = map.replace(/^MAP_/, "");
  if (/UNUSED/.test(name)) return null;
  const special = Object.keys(MAP_AREAS).find((k) => name.startsWith(k));
  const id = special ? MAP_AREAS[special] : areaIds.find((a) => slug(name) === a || slug(name).startsWith(a + "-"));
  if (!id) return null;
  const rest = special ? name.slice(special.length) : slug(name).slice(id.length);
  // "B1F", "2F 1R" stay as they are; words get a capital: "Low Tide Ice Room", "South"
  const part = rest.replace(/^[-_]/, "").split(/[-_]/).filter(Boolean)
    .map((w) => (/^room\d+$/i.test(w) ? `Room ${w.slice(4)}` : /\d/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join(" ").replace(/\b(Diancie|Heatran|Steven)s\b/, "$1's");
  return [id, special?.startsWith("UNDERWATER") ? undefined : part || undefined];
}

/** SPECIES_ZIGZAGOON_GALARIAN → ["Zigzagoon", "Galarian form"] */
function species(constant) {
  const id = constant.replace(/^SPECIES_/, "").toLowerCase().replace(/_/g, "-").replace(/-galarian$/, "-galar").replace(/-alolan$/, "-alola");
  return [speciesName(id), regionalForm(id)];
}

const byArea = new Map();
const unmatched = new Set();
for (const group of groups) {
  for (const entry of group.encounters ?? []) {
    if (!entry.map) continue; // the Battle Pyramid and Battle Pike tables
    const place = areaOf(entry.map);
    if (!place) {
      if (!/UNUSED/.test(entry.map)) unmatched.add(entry.map);
      continue;
    }
    const [id, subArea] = place;
    const underwater = /UNDERWATER/.test(entry.map);
    const list = byArea.get(id) ?? [];
    byArea.set(id, list);
    for (const [field, method] of Object.entries({ ...METHODS, fishing_mons: null })) {
      const mons = entry[field]?.mons;
      if (!mons) continue;
      mons.forEach((mon, slot) => {
        const [name, note] = species(mon.species);
        const how = underwater ? "seaweed" : method ?? fishingMethod(slot);
        const rate = RATES[field]?.[slot];
        const same = list.find((e) => e.species === name && e.method === how && e.subArea === subArea && e.note === note);
        if (same) same.rate = (same.rate ?? 0) + (rate ?? 0);
        else list.push({ species: name, method: how, ...(rate !== undefined && { rate }), ...(note && { note }), ...(subArea && { subArea }), ...(!subArea && { mainMap: true }) });
      });
    }
  }
}

// An area's main map has no part in its name ("MAP_SCORCHED_SLAB"). When the area has other
// parts, its table gets a name too ("1F" next to floors), or the app would show it on every
// part's tab, mixed in with that part's own table.
for (const list of byArea.values()) {
  const parts = list.map((e) => e.subArea).filter(Boolean);
  for (const e of list) {
    if (e.mainMap && parts.length) e.subArea = parts.some((p) => /^B?\d+F\b/.test(p)) ? "1F" : "Main";
    delete e.mainMap;
  }
}

// Every species the tables have anywhere, to flag nuzlocke.app entries worth checking
const wildAnywhere = new Set([...byArea.values()].flat().map((e) => e.species));
const suspectLog = [];
// nuzlocke.app entries checked and found wrong, by area. Route 105: Route 106's Rock Smash
// Pokémon, which the source never has on Route 105.
const NOT_THERE = { "route-105": ["Binacle", "Wimpod", "Dwebble"] };

let replaced = 0;
for (const area of data.areas) {
  const list = byArea.get(area.id);
  if (!list?.length) continue;
  // Pokémon nuzlocke.app lists that the tables don't have (gifts, static encounters, raids)
  // stay as they were, except the ones known to be wrong. Those the tables have somewhere else
  // may be wrong too (or a gift or static encounter there): they're listed to check by hand.
  const inTables = new Set(list.map((e) => e.species));
  const wrong = NOT_THERE[area.id] ?? [];
  const kept = area.encounters.filter((e) => !inTables.has(e.species) && !wrong.includes(e.species));
  const suspect = kept.filter((e) => wildAnywhere.has(e.species));
  if (suspect.length) suspectLog.push(`${area.name}: ${suspect.map((e) => e.species).join(", ")}`);
  area.encounters = [...list, ...kept];
  replaced++;
}
// Gifts, trades and Pokémon standing in one place, which nuzlocke.app lists as wild: how you get
// them, checked in the source's scripts (each map's scripts.inc, data/scripts/hall_of_fame.inc for
// what the Champion unlocks, src/data/trade.h). There's no method for trades, so they're gifts.
const trade = (wanted, where) => ({ method: "gift", note: `Trade for your ${wanted}, ${where}` });
const FROM_BIRCH = { method: "gift", postGame: true, note: "From Professor Birch once your Hoenn Pokédex is complete" };
const NOT_WILD = {
  "littleroot-town": {
    Cosmog: { method: "gift", postGame: true, note: "From Professor Birch after you become Champion" },
    Chikorita: FROM_BIRCH, Cyndaquil: FROM_BIRCH, Totodile: FROM_BIRCH,
  },
  "rustboro-city": { Pawniard: trade("Gothita", "in a house") },
  "dewford-town": { Tropius: trade("Croagunk", "in Dewford Hall") },
  "verdanturf-town": { Happiny: trade("Pyukumuku", "in the Friendship Rater's house") },
  "meteor-falls": { Jirachi: { method: "static", note: "Jirachi's room, off B1F" } },
  "lavaridge-town": { Wynaut: { method: "gift-egg", note: "Egg from the old woman by the hot springs" } },
  "new-mauville": { Rotom: { method: "static" } },
  "weather-institute": { Castform: { method: "gift", note: "From the scientist after you beat Team Aqua there" } },
  "fortree-city": { Karrablast: trade("Shelmet", "in a house") },
  "scorched-slab": { Heatran: { method: "static", note: "Heatran's room, off B2F" } },
  "ember-path": { Moltres: { method: "static" } },
  "team-aqua-hideout": { Electrode: { method: "static", note: "Looks like an item on B1F" } },
  "mossdeep-city": { Meltan: { method: "gift", postGame: true, note: "In Steven's house after you become Champion" } },
  "shoal-cave": { Articuno: { method: "static", note: "Ice room, at low tide" } },
  "cave-of-origin": { Diancie: { method: "static", note: "Diancie's room" } },
  "abandoned-ship": { Spiritomb: { method: "static", note: "Trash can on B1F: needs an Odd Keystone and a Lickitung or Slugma in your party" } },
  "altering-cave": { Mewtwo: { method: "static", note: "B1F" } },
};
for (const [id, changes] of Object.entries(NOT_WILD)) {
  const area = data.areas.find((a) => a.id === id);
  for (const [name, change] of Object.entries(changes)) {
    // Only the entry without a chance: the same species can be in the wild tables too
    const entry = area?.encounters.find((e) => e.species === name && e.rate === undefined);
    if (entry) Object.assign(entry, change);
    else console.log(`  ${id}: no ${name} to correct`);
  }
}
// Legendaries nuzlocke.app doesn't list, from the same scripts. Those with a chamber or an island
// of their own get an area for it, as in Emerald's list (saves name these places too).
// The Regis' doors only need Dive, so they come after Route 134. The rest wait for the Champion:
// the ferry (LilycoveCity_Harbor) and the Weather Institute's reports of abnormal weather.
const REGI_DOOR = "Opens from the Sealed Chamber, with Wailord first and Relicanth last in your party";
const FERRY = "by ferry from Lilycove";
const LEGENDARIES = [
  { id: "new-mauville", mons: { Zapdos: { method: "static" } } },
  { id: "sky-pillar", mons: { Rayquaza: { method: "static", note: "At the top, once it has calmed Groudon and Kyogre in Sootopolis" } } },
  { id: "sealed-chamber", name: "Sealed Chamber", after: "route-134", mons: { Regigigas: { method: "static", note: "With Regirock, Regice and Registeel in your party" } } },
  { id: "desert-ruins", name: "Desert Ruins", after: "sealed-chamber", mons: { Regirock: { method: "static", note: REGI_DOOR } } },
  { id: "island-cave", name: "Island Cave", after: "desert-ruins", mons: { Regice: { method: "static", note: REGI_DOOR } } },
  { id: "ancient-tomb", name: "Ancient Tomb", after: "island-cave", mons: { Registeel: { method: "static", note: REGI_DOOR } } },
  { id: "terra-cave", name: "Terra Cave", postGame: true, mons: { Groudon: { method: "static", note: "Ask at the Weather Institute where the drought is" } } },
  { id: "marine-cave", name: "Marine Cave", postGame: true, mons: { Kyogre: { method: "static", note: "Ask at the Weather Institute where the heavy rain is" } } },
  // The TV news at home picks which one roams (PlayersHouse_1F); the other waits on the island
  { id: "southern-island", name: "Southern Island", postGame: true, mons: Object.fromEntries(["Latios", "Latias"].map((lati) => [lati, { method: "static", note: `If it isn't the one roaming Hoenn. Eon Ticket from your rival on Route 103, then ${FERRY}` }])) },
  { id: "navel-rock", name: "Navel Rock", postGame: true, mons: Object.fromEntries(["Lugia", "Ho-Oh"].map((bird) => [bird, { method: "static", note: `Mystic Ticket from Cynthia in Mossdeep City, then ${FERRY}` }])) },
  { id: "birth-island", name: "Birth Island", postGame: true, mons: { Deoxys: { method: "static", note: `Aurora Ticket from Steven in Meteor Falls, then ${FERRY}` } } },
  { id: "faraway-island", name: "Faraway Island", postGame: true, mons: { Mew: { method: "static", note: `Old Sea Map from the Abandoned Ship's hidden rooms, then ${FERRY}` } } },
];
for (const { id, name, after, postGame, mons } of LEGENDARIES) {
  let area = data.areas.find((a) => a.id === id);
  if (!area) {
    area = { id, name, encounters: [] };
    data.areas.splice(after ? data.areas.findIndex((a) => a.id === after) + 1 : data.areas.length, 0, area);
  }
  if (postGame) area.postGame = true;
  for (const [species, how] of Object.entries(mons)) {
    const entry = area.encounters.find((e) => e.species === species && e.rate === undefined);
    if (entry) Object.assign(entry, how);
    else area.encounters.push({ species, ...how });
  }
}
// Whole areas: Altering Cave's entrance on Route 103 only opens then, and Artisan Cave is on the
// Battle Frontier. They're after the story already. Littleroot isn't one: it has items early on.
for (const area of data.areas) if (["artisan-cave", "altering-cave"].includes(area.id)) area.postGame = true;

data.source = "BuffelSaft's pokeemerald (src/data/wild_encounters.json) and nuzlocke.app";
writeFileSync(OUT, JSON.stringify(data) + "\n");
console.log(`inclement-emerald.json: wild Pokémon from the source for ${replaced}/${data.areas.length} areas` + (unmatched.size ? `; maps with no area: ${[...unmatched].join(", ")}` : ""));
if (suspectLog.length) console.log(`  kept from nuzlocke.app, though the tables only have them elsewhere: ${suspectLog.join("; ")}`);
if (unknownSpecies.size) console.log(`  unknown species: ${[...unknownSpecies].join(", ")}`);
