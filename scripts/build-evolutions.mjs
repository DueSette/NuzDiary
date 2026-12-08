// Builds src/data/evolutions.json: what each species can evolve into, from PokéAPI's
// pokemon_species.csv (its "evolves_from_species_id" column), for the Evolve action.
//
//   npm run data:build   # also writes src/data/evolutions.json

import { readFileSync, writeFileSync } from "node:fs";
import { readCsv } from "./pokeapi-csv.mjs";

// species.json lists names in National Dex order, so a species' id is its index + 1.
const names = JSON.parse(readFileSync("src/data/species.json", "utf8"));
const evolutions = {};
for (const row of readCsv("data-source/pokeapi/pokemon_species.csv")) {
  const from = names[Number(row.evolves_from_species_id) - 1];
  const to = names[Number(row.id) - 1];
  if (row.evolves_from_species_id && from && to) (evolutions[from] ??= []).push(to);
}
writeFileSync("src/data/evolutions.json", JSON.stringify(evolutions) + "\n");
console.log(`evolutions: ${Object.keys(evolutions).length} species can evolve`);
