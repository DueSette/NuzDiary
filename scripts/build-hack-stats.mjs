// Facts about each ROM hack for the New Run picker: how many Pokémon it has, which generations
// they come from and how many can be found in the wild or as gifts. Worked out from the hack's
// Pokédex (build-dex.mjs), encounter data (build-hacks.mjs, build-app-hacks.mjs, build-seaglass.mjs) and milestones
// (build-milestones.mjs), so run it after those.
// Writes src/data/hack-stats.json.

import { existsSync, readFileSync, writeFileSync } from "node:fs";

// Hack id → its Pokédex file (hacks that share a Pokédex share a file).
const HACKS = {
  "renegade-platinum": "renegade-platinum",
  "sacred-gold": "sacred-gold-storm-silver",
  "storm-silver": "sacred-gold-storm-silver",
  "elite-redux": "elite-redux",
  lazarus: "lazarus",
  "blaze-black": "blaze-black-volt-white",
  "volt-white": "blaze-black-volt-white",
  "blaze-black-2-redux": "bbvw2-redux",
  "volt-white-2-redux": "bbvw2-redux",
  // Only when its documentation was there to build from (see seaglass-doc.mjs)
  ...(existsSync("src/data/encounters/emerald-seaglass.json") && { "emerald-seaglass": "emerald-seaglass" }),
  // Only when its docs were there to build from (see platinum-kaizo-docs.mjs)
  ...(existsSync("src/data/encounters/platinum-kaizo.json") && { "platinum-kaizo": "platinum-kaizo" }),
};

// The last National Pokédex number of each generation.
const GENERATION_ENDS = [151, 251, 386, 493, 649, 721, 809, 905, 1025];
const generationOf = (dex) => GENERATION_ENDS.findIndex((end) => dex <= end) + 1;

// Hacks built from nuzlocke.app's lists (build-app-hacks.mjs). Their Pokédex is the National
// one up to their newest generation, not their own, so the number of Pokémon isn't known;
// generations come from the Pokémon found in the wild and on bosses' teams instead.
const APP_HACKS = ["inclement-emerald", "run-and-bun", "rising-ruby", "sinking-sapphire", "radical-red", "unbound", "emerald-kaizo", "new-generations", "glazed", "blazing-emerald"];

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
// (0: a hack's own Pokémon, in no generation)
const sortedGenerations = (dexNumbers) => [...new Set(dexNumbers.filter((dex) => dex > 0).map(generationOf))].sort((a, b) => a - b);
const stats = {};
for (const [id, dexId] of Object.entries(HACKS)) {
  const dex = read(`src/data/dex/${dexId}.json`);
  const generations = sortedGenerations(Object.values(dex.species).map((s) => s.dex));
  const { areas } = read(`src/data/encounters/${id}.json`);
  const catchable = new Set(areas.flatMap((area) => area.encounters.map((e) => e.species)));
  stats[id] = { species: Object.keys(dex.species).length, generations, catchable: catchable.size };
}
const SPECIES = read("src/data/species.json");
for (const id of APP_HACKS) {
  const { areas } = read(`src/data/encounters/${id}.json`);
  const catchable = new Set(areas.flatMap((area) => area.encounters.map((e) => e.species)));
  const fought = read(`src/data/milestones/${id}.json`).milestones.flatMap((m) => m.team.map((p) => p.species));
  const seen = [...catchable, ...fought].map((name) => SPECIES.indexOf(name) + 1).filter((dex) => dex > 0);
  stats[id] = { generations: sortedGenerations(seen), catchable: catchable.size };
}
writeFileSync("src/data/hack-stats.json", JSON.stringify(stats, null, 2) + "\n");
console.log("hack-stats.json:", Object.entries(stats).map(([id, s]) => `${id} ${s.species ?? "?"}/${s.catchable}`).join(", "));
