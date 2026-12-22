// Builds encounter data for ROM hacks whose only machine-readable source is nuzlocke.app's
// route list (Inclement Emerald, Rising Ruby / Sinking Sapphire, Radical Red, Unbound, Emerald Kaizo), and for
// Scarlet/Violet, which PokéAPI has no encounters for. Run & Bun has its own, from dekzeh's
// sheet (build-run-and-bun.mjs).
//
//   npm run data:download   # fetches routes.json into data-source/nuzlocke-app (git-ignored)
//   npm run data:build      # also writes src/data/encounters/<hack>.json
//
// nuzlocke.app lists each area's Pokémon in story order, but not how they're found, their
// levels or their rates. So every Pokémon gets the method "wild" (shown as grass, cave or
// building depending on the area) except the starters, which are gifts. Their bosses come
// from the same source, in build-milestones.mjs.

import { readFileSync, writeFileSync } from "node:fs";
import { regionalForm, speciesName, unknownSpecies } from "./species-names.mjs";

// Our hack id → nuzlocke.app's game id (its key in routes.json).
export const APP_HACKS = {
  "inclement-emerald": "incem",
  "rising-ruby": "rrss",
  "sinking-sapphire": "ssaph",
  "radical-red": "radred",
  "emerald-kaizo": "emkaizo",
  unbound: "unbound",
  "new-generations": "newgen",
  glazed: "glazed",
  "blazing-emerald": "blazingem",
  // Official games with no wild-encounter data in PokéAPI
  scarlet: "sc",
  violet: "vi",
};

const routes = JSON.parse(readFileSync("data-source/nuzlocke-app/routes.json", "utf8"));
// Emerald Kaizo's list spells Fortree "Foretree"
for (const entry of routes.emkaizo) entry.name = entry.name.replace(/^Foretree\b/, "Fortree");
// New Generations' list misspells a few places
const NEWGEN_PLACES = { "Viridan Forest": "Viridian Forest", "Seafom Islands": "Seafoam Islands", "Safari zone": "Safari Zone", "Vermillion City Gym": "Vermilion City Gym", "Fuschia City Gym": "Fuchsia City Gym" };
for (const entry of routes.newgen) entry.name = NEWGEN_PLACES[entry.name] ?? entry.name;
// Glazed's list misspells a few places
const GLAZED_PLACES = { "OceanView Power Plant": "Oceanview Power Plant", "Whirl Islandspokemon": "Whirl Islands", "Ilex Forst": "Ilex Forest", "Nitor Isle": "Nitro Isle" };
for (const entry of routes.glazed) entry.name = GLAZED_PLACES[entry.name] ?? entry.name;
// Scarlet/Violet's spell West Province "Weat Province" once
for (const entry of [...routes.sc, ...routes.vi]) entry.name = entry.name.replace(/^Weat Province/, "West Province");
const slug = (name) => name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

for (const [hackId, appId] of Object.entries(APP_HACKS)) {
  const areas = routes[appId]
    .filter((entry) => entry.type === "route" && entry.encounters?.length)
    .map((route) => {
      const seen = new Set();
      const encounters = [];
      for (const identifier of route.encounters) {
        const species = speciesName(identifier);
        const note = regionalForm(identifier);
        // The same species twice (e.g. a regional form and the normal one) only if they differ.
        if (seen.has(species + note)) continue;
        seen.add(species + note);
        // New Generations' Gift House gives one of the nine regional starters
        encounters.push({ species, method: route.name === "Starter" || route.name === "Gift House" ? "gift" : "wild", ...(note && { note }) });
      }
      return { id: slug(route.name), name: route.name, encounters };
    });
  writeFileSync(`src/data/encounters/${hackId}.json`, JSON.stringify({ source: "nuzlocke.app", areas }) + "\n");
  console.log(`${hackId}.json: ${areas.length} areas`);
}
if (unknownSpecies.size) console.log(`\nUnrecognised species identifiers: ${[...unknownSpecies].join(", ")}`);
