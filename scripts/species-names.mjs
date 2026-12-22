// nuzlocke.app's Pokémon identifiers ("mr-mime", "rattata-alola") → our species names
// ("Mr. Mime", "Rattata"), via the PokéAPI CSVs. Shared by build-milestones.mjs and
// build-app-hacks.mjs.

import { readCsv } from "./pokeapi-csv.mjs";

const speciesNames = Object.fromEntries(
  readCsv("data-source/pokeapi/pokemon_species_names.csv")
    .filter((n) => n.local_language_id === "9")
    .map((n) => [n.pokemon_species_id, n.name]),
);
const nameByIdentifier = Object.fromEntries(
  readCsv("data-source/pokeapi/pokemon.csv").map((p) => [p.identifier, speciesNames[p.species_id]]),
);
const identifiers = Object.keys(nameByIdentifier);
const startingWith = (prefix) => nameByIdentifier[identifiers.find((id) => id.startsWith(`${prefix}-`))];

// Spellings nuzlocke.app uses that PokéAPI doesn't.
const ALIASES = { typenull: "type-null", "mr.mime": "mr-mime", chiyu: "chi-yu", kanghaskan: "kangaskhan" };

// Pokémon a hack invents (Blazing Emerald's), named as the hack names them
const HACK_SPECIES = { mallarki: "Mallarki", chrysalix: "Chrysalix", goolossal: "Goolossal", drasparath: "Drasparath" };

/** Identifiers that matched nothing, to report at the end of a build. */
export const unknownSpecies = new Set();

/** The species name for an identifier, or "Unknown Pokémon" (reported in unknownSpecies). */
export function speciesName(raw) {
  if (HACK_SPECIES[raw]) return HACK_SPECIES[raw];
  const identifier = ALIASES[raw] ?? raw;
  const base = identifier.split("-")[0];
  const name =
    nameByIdentifier[identifier] ??
    // A form PokéAPI names differently, e.g. "jellicent" → "jellicent-male"
    startingWith(identifier) ??
    // A form nuzlocke.app names differently, e.g. "rotom-wash" → "rotom", "indeedee-f" → "indeedee-male"
    nameByIdentifier[base] ??
    startingWith(base);
  if (!name) unknownSpecies.add(raw);
  // A few entries are placeholders in the source data (e.g. "f00"); don't invent a name.
  return name ?? "Unknown Pokémon";
}

// Blazing Emerald adds its own Hoenn forms ("tentacool-hoenn")
const REGIONS = { alola: "Alolan", galar: "Galarian", hisui: "Hisuian", paldea: "Paldean", hoenn: "Hoenn" };

/** "Alolan form" for "rattata-alola", and so on; undefined for everything else. */
export function regionalForm(identifier) {
  const region = Object.keys(REGIONS).find((r) => identifier.endsWith(`-${r}`) || identifier.includes(`-${r}-`));
  return region && `${REGIONS[region]} form`;
}
