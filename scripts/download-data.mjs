// Downloads the source data the build scripts need:
// - PokéAPI's CSV files into data-source/pokeapi (for build-encounters.mjs)
// - Drayano's ROM hack docs into data-source/hacks (for build-hacks.mjs), from fan-wiki
//   repositories that keep copies of the original documentation
import { mkdirSync, writeFileSync } from "node:fs";

const FILES = [
  "encounters", "encounter_slots", "encounter_methods", "encounter_condition_values",
  "encounter_condition_value_map", "location_areas", "locations", "location_names",
  "pokemon", "pokemon_species_names", "pokemon_types", "versions",
];
const BASE = "https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/";

mkdirSync("data-source/pokeapi", { recursive: true });
for (const name of FILES) {
  const response = await fetch(`${BASE}${name}.csv`);
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  writeFileSync(`data-source/pokeapi/${name}.csv`, await response.text());
  console.log(`downloaded ${name}.csv`);
}

const HACK_DOCS = {
  "renegade-platinum-wild.txt": ["renegade-platinum-wiki", "Wild Pokemon.txt"],
  "sgss-locations.txt": ["sgss-wiki", "Pokemon Locations.txt"],
  "bbvw2-wild.txt": ["bbvw2-redux-wiki", "Wild Area Changes.txt"],
  "bbvw2-gifts.txt": ["bbvw2-redux-wiki", "Gift Pokemon.txt"],
};
mkdirSync("data-source/hacks", { recursive: true });
for (const [file, [repo, doc]] of Object.entries(HACK_DOCS)) {
  const url = `https://raw.githubusercontent.com/zhenga8533-archive/${repo}/HEAD/data/documentation/${encodeURIComponent(doc)}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${doc}: HTTP ${response.status}`);
  writeFileSync(`data-source/hacks/${file}`, await response.text());
  console.log(`downloaded ${doc}`);
}
