// Facts about each ROM hack for the New Run picker: how many Pokémon it has, which generations
// they come from and how many can be found in the wild or as gifts. Worked out from the hack's
// Pokédex (build-dex.mjs) and encounter data (build-hacks.mjs), so run it after both.
// Writes src/data/hack-stats.json.

import { readFileSync, writeFileSync } from "node:fs";

// Hack id → its Pokédex file (hacks that share a Pokédex share a file).
const HACKS = {
  "renegade-platinum": "renegade-platinum",
  "sacred-gold": "sacred-gold-storm-silver",
  "storm-silver": "sacred-gold-storm-silver",
  "blaze-black-2-redux": "bbvw2-redux",
  "volt-white-2-redux": "bbvw2-redux",
};

// The last National Pokédex number of each generation.
const GENERATION_ENDS = [151, 251, 386, 493, 649, 721, 809, 905, 1025];
const generationOf = (dex) => GENERATION_ENDS.findIndex((end) => dex <= end) + 1;

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const stats = {};
for (const [id, dexId] of Object.entries(HACKS)) {
  const dex = read(`src/data/dex/${dexId}.json`);
  const generations = [...new Set(Object.values(dex.species).map((s) => generationOf(s.dex)))].sort((a, b) => a - b);
  const { areas } = read(`src/data/encounters/${id}.json`);
  const catchable = new Set(areas.flatMap((area) => area.encounters.map((e) => e.species)));
  stats[id] = { species: Object.keys(dex.species).length, generations, catchable: catchable.size };
}
writeFileSync("src/data/hack-stats.json", JSON.stringify(stats, null, 2) + "\n");
console.log("hack-stats.json:", Object.entries(stats).map(([id, s]) => `${id} ${s.species}/${s.catchable}`).join(", "));
