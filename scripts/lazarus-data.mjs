// Pokémon Lazarus's data, from its author Nemo622's public "Lazarus Data" workbook (a Google
// Sheet, exported as .xlsx to data-source/hacks/lazarus/lazarus-data.xlsx, git-ignored; see
// download-data.mjs). Only facts are read from it. Shared by build-lazarus.mjs and build-dex.mjs.

import { existsSync } from "node:fs";
import { readCsv } from "./pokeapi-csv.mjs";
import { readXlsx } from "./xlsx-text.mjs";

export const LAZARUS_FILE = "data-source/hacks/lazarus/lazarus-data.xlsx";
export const LAZARUS_SOURCE = "Nemo622's Lazarus Data workbook";
export const hasLazarus = () => existsSync(LAZARUS_FILE);

let sheets = null;
/** The workbook's sheets: name → rows */
export function lazarus() {
  sheets ??= readXlsx(LAZARUS_FILE);
  return sheets;
}

// National Pokédex number → English name, from PokéAPI
const englishNames = Object.fromEntries(
  readCsv("data-source/pokeapi/pokemon_species_names.csv").filter((n) => n.local_language_id === "9").map((n) => [n.pokemon_species_id, n.name]),
);
export const nationalName = (dex) => englishNames[String(dex)];

// The Paldean Tauros breeds, which the workbook calls -A, -B and -C
const TAUROS = { A: "Aqua Breed", B: "Blaze Breed", C: "Combat Breed" };

let byName = null;
/**
 * A Pokémon as the workbook names it → { species, form, dex }: "Hisuian Voltorb" → Voltorb,
 * form "Hisuian"; "Paldean Tauros-A" → Tauros, form "Paldean Aqua Breed"; "Pyroar♂" → Pyroar.
 * Every row of its Pokémon Data sheet gives the National Pokédex number, which settles the species.
 */
export function lazarusSpecies(raw) {
  if (!byName) {
    byName = new Map();
    for (const row of lazarus().get("Pokemon Data").slice(2)) {
      if (row?.[0] && Number(row[1]) > 0) byName.set(clean(row[0]), Number(row[1]));
    }
  }
  const name = clean(raw);
  const dex = byName.get(name) ?? byName.get(name.replace(/[♂♀]$/, ""));
  if (!dex) return null;
  const species = nationalName(dex);
  let form = name.replace(/[♂♀]$/, "");
  for (const word of species.split(/[\s-]+/)) form = form.replace(word, "");
  form = form.replace(/^Paldean\s*-?\s*([ABC])$/, (_, breed) => `Paldean ${TAUROS[breed]}`).replace(/\s+/g, " ").replace(/^[\s:-]+|[\s:-]+$/g, "");
  return { species, form: form || undefined, dex };
}

/** "Wanderer`s Woods" → "Wanderer's Woods" */
export const clean = (text) => String(text).replace(/`/g, "'").trim();
