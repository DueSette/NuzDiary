// Fills in Unbound's encounters (src/data/encounters/unbound.json) from ydarissep's Unbound
// Pokédex (github.com/ydarissep/Unbound-Pokedex, src/locations/encounters.json), data-mined from
// the game: every map's grass (any time, day, night), surfing, fishing and Rock Smash Pokémon
// with levels. Chances come from the slot (the game engine's standard rates). Only those facts
// are used; the repository has no licence.
//
//   data-source/hacks/unbound/encounters.json   (git-ignored; see CREDITS.md)
//
// Run after build-app-hacks.mjs: it keeps nuzlocke.app's areas (their ids are what runs store)
// and story order, and replaces the wild Pokémon of every area the source covers. Gifts, raids
// and static encounters, which aren't in the tables, keep nuzlocke.app's entries. Maps the source
// couldn't name ("Unknown"), and places nuzlocke.app's list doesn't have, are left out.

import { existsSync, readFileSync, writeFileSync } from "node:fs";

const SOURCE = "data-source/hacks/unbound/encounters.json";
const OUT = "src/data/encounters/unbound.json";

if (!existsSync(SOURCE)) {
  console.log("unbound.json: no encounters.json, keeping nuzlocke.app's lists");
  process.exit(0);
}

const data = JSON.parse(readFileSync(OUT, "utf8"));
const maps = JSON.parse(readFileSync(SOURCE, "utf8"));
const speciesList = JSON.parse(readFileSync("src/data/species.json", "utf8"));

// The engine's chance for each slot (FireRed's tables): fishing slots 0–1 are the Old Rod,
// 2–4 the Good Rod, 5–9 the Super Rod
const GRASS = [20, 20, 10, 10, 10, 10, 5, 5, 4, 4, 1, 1];
const WATER = [60, 30, 5, 4, 1];
const FISHING = [70, 30, 60, 20, 20, 40, 40, 15, 4, 1];
const fishingMethod = (slot) => (slot < 2 ? "old-rod" : slot < 5 ? "good-rod" : "super-rod");
const TABLES = {
  grassAnytime: { method: () => "walk", rates: GRASS },
  grassDay: { method: () => "walk", rates: GRASS, note: "Day" },
  grassNight: { method: () => "walk", rates: GRASS, note: "Night" },
  water: { method: () => "surf", rates: WATER },
  rockSmash: { method: () => "rock-smash", rates: WATER },
  fishing: { method: fishingMethod, rates: FISHING },
};

// SPECIES_ constants of every species: "Mr. Mime" → MR_MIME, "Nidoran♀" → NIDORAN_F
const constant = (name) => name.replace(/['’.:]/g, "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/♀/g, "_F").replace(/♂/g, "_M").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");
const CONSTANTS = speciesList.map((name) => [constant(name), name]).sort((a, b) => b[0].length - a[0].length);
const REGIONS = { A: "Alolan", ALOLA: "Alolan", G: "Galarian", GALAR: "Galarian", H: "Hisuian" };
// Forms named by a letter or a short word, per species
const SPECIES_FORMS = {
  Oricorio: { Y: "Pom-Pom", P: "Pa'u", S: "Sensu" },
  Pumpkaboo: { S: "Small", M: "Average", L: "Large", XL: "Super" },
  Gourgeist: { S: "Small", M: "Average", L: "Large", XL: "Super" },
  Basculin: { RED: "Red-Striped", BLUE: "Blue-Striped" },
  Minior: { SHIELD: "Meteor" },
};
const unknown = new Set();
/** SPECIES_GRAVELER_A → ["Graveler", "Alolan form"]; SPECIES_ORICORIO_P → ["Oricorio", "P form"] */
function species(raw) {
  const id = raw.replace(/^SPECIES_/, "");
  const match = CONSTANTS.find(([c]) => id === c || id.startsWith(c + "_"));
  if (!match) {
    unknown.add(raw);
    return [id, undefined];
  }
  const suffix = id.slice(match[0].length + 1);
  if (!suffix) return [match[1]];
  const form = SPECIES_FORMS[match[1]]?.[suffix] ?? (/^(Deerling|Sawsbuck)$/.test(match[1]) ? undefined : REGIONS[suffix]) ?? suffix.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return [match[1], `${form} form`];
}

const slug = (name) => name.toLowerCase().replace(/_/g, "-");
const areaIds = data.areas.map((a) => a.id).sort((a, b) => b.length - a.length);
// Map names that don't start with their area's id
const MAP_AREAS = { THUNDERCAP_MT: "thundercap-mt", ROV_POST_GAME: "ruins-of-void", VICTORY_ROAD: "victory-road" };
/** "ICICLE_CAVE_B1F" → ["icicle-cave", "B1F"] */
function areaOf(map) {
  const special = Object.keys(MAP_AREAS).find((k) => map.startsWith(k));
  const id = special ? MAP_AREAS[special] : areaIds.find((a) => slug(map) === a || slug(map).startsWith(a + "-"));
  if (!id) return null;
  const rest = special ? map.slice(special.length) : slug(map).slice(id.length);
  const part = rest.split(/[-_]/).filter(Boolean)
    .map((w) => (/\d/.test(w) && w.length > 1 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join(" ");
  return [id, part || undefined];
}

const byArea = new Map();
const skipped = new Set();
let unnamed = 0;
for (const { mapName, encounters } of maps) {
  if (mapName === "Unknown") { unnamed++; continue; }
  const place = areaOf(mapName);
  if (!place) { skipped.add(mapName); continue; }
  const [id, subArea] = place;
  const underwater = mapName.startsWith("UNDERWATER");
  const list = byArea.get(id) ?? [];
  byArea.set(id, list);
  for (const [table, { method, rates, note }] of Object.entries(TABLES)) {
    encounters[table]?.slots.forEach((slot, i) => {
      const [name, form] = species(slot.species);
      const how = underwater ? "seaweed" : method(i);
      const notes = [form, note].filter(Boolean).join(" · ") || undefined;
      const same = list.find((e) => e.species === name && e.method === how && e.note === notes && e.subArea === subArea);
      if (same) {
        same.rate += rates[i];
        same.minLevel = Math.min(same.minLevel, slot.minLevel);
        same.maxLevel = Math.max(same.maxLevel, slot.maxLevel);
      } else {
        list.push({ species: name, method: how, minLevel: slot.minLevel, maxLevel: slot.maxLevel, rate: rates[i], ...(notes && { note: notes }), ...(subArea && { subArea }) });
      }
    });
  }
}

let replaced = 0;
for (const area of data.areas) {
  const list = byArea.get(area.id);
  if (!list?.length) continue;
  // Pokémon nuzlocke.app lists that the tables don't have (gifts, static encounters, raids)
  // stay as they were
  const inTables = new Set(list.map((e) => e.species));
  area.encounters = [...list, ...area.encounters.filter((e) => !inTables.has(e.species))];
  replaced++;
}
data.source = "ydarissep's Unbound Pokédex (data-mined) and nuzlocke.app";
writeFileSync(OUT, JSON.stringify(data) + "\n");
console.log(`unbound.json: wild Pokémon from the source for ${replaced}/${data.areas.length} areas; ${unnamed} unnamed maps left out` + (skipped.size ? `; maps with no area: ${[...skipped].join(", ")}` : ""));
if (unknown.size) console.log(`  unknown species: ${[...unknown].join(", ")}`);
