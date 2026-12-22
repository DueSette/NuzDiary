// Pokémon Elite Redux's game data, as compiled by ForwardFeed's ER-nextdex (the hack's online
// dex) from the hack's source: static/js/data/gameDataV<version>.json in
// github.com/ForwardFeed/ER-nextdex, kept as data-source/hacks/elite-redux/gameData.json
// (git-ignored; see download-data.mjs). Only facts are read from it; it's parsed as JSON.
//
// Species, moves, abilities, items, maps and trainer classes are referred to by their position
// in the file's lists. Shared by build-elite-redux.mjs, build-dex.mjs and build-area-details.mjs.

import { existsSync, readFileSync } from "node:fs";
import { readCsv } from "./pokeapi-csv.mjs";

export const ER_FILE = "data-source/hacks/elite-redux/gameData.json";
export const ER_VERSION = "2.65-final";
export const ER_SOURCE = `Elite Redux ${ER_VERSION} game data, from ForwardFeed's ER-nextdex`;

export const hasEliteRedux = () => existsSync(ER_FILE);

let cached = null;
/** The game data, read once */
export function eliteRedux() {
  cached ??= JSON.parse(readFileSync(ER_FILE, "utf8"));
  return cached;
}

// PokéAPI's species: identifier ("mr-mime") → English name ("Mr. Mime")
const englishNames = Object.fromEntries(
  readCsv("data-source/pokeapi/pokemon_species_names.csv").filter((n) => n.local_language_id === "9").map((n) => [n.pokemon_species_id, n.name]),
);
const nationalByIdentifier = new Map(readCsv("data-source/pokeapi/pokemon_species.csv").map((s) => [s.identifier, englishNames[s.id]]));

// Words in Elite Redux's species constants → how a form is named in NuzDiary
const FORM_WORDS = { alolan: "Alolan", alola: "Alolan", galarian: "Galarian", galar: "Galarian", hisuian: "Hisuian", hisui: "Hisuian", paldean: "Paldean", paldea: "Paldean" };

const speciesCache = new Map();
/**
 * A species by its position: { species, form, national }. "SPECIES_NOIBAT_REDUX" → Noibat,
 * form "Redux"; "SPECIES_ZIGZAGOON_GALARIAN" → Zigzagoon, form "Galarian". Elite Redux's own
 * Pokémon (Phantowl) keep the hack's name and have national: false.
 */
export function erSpecies(index) {
  if (speciesCache.has(index)) return speciesCache.get(index);
  const entry = eliteRedux().species[index];
  // "MR_MIME" → mr-mime, "HO_OH" → ho-oh: PokéAPI's identifiers join the same words with "-"
  const words = entry.NAME.replace(/^SPECIES_/, "").toLowerCase().split("_");
  let result = null;
  for (let n = words.length; n >= 1 && !result; n--) {
    const name = nationalByIdentifier.get(words.slice(0, n).join("-"));
    if (!name) continue;
    const rest = words.slice(n);
    const form = rest.map((w) => FORM_WORDS[w] ?? w[0].toUpperCase() + w.slice(1)).join(" ") || undefined;
    result = { species: name, form, national: true };
  }
  result ??= { species: entry.name, national: false };
  speciesCache.set(index, result);
  return result;
}

export const moveName = (index) => eliteRedux().moves[index]?.name;
export const abilityName = (index) => eliteRedux().abilities[index]?.name;
export const itemName = (index) => (index ? eliteRedux().items[index]?.name : undefined);
export const mapName = (index) => eliteRedux().mapsT[index];
export const mapConstant = (index) => eliteRedux().MAPST[index];

/** Gender: Elite Redux stores percent female × 254 (255 = genderless) → eighths female, −1 genderless */
export const genderRate = (value) => (value === 255 ? -1 : Math.round((value / 254 / 100) * 8));

/** A trainer Pokémon's ability: its slot (abi) in the species' three abilities */
export const memberAbility = (member) => abilityName(eliteRedux().species[member.spc].stats.abis[member.abi]);
