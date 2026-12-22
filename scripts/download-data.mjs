// Downloads the source data the build scripts need:
// - PokéAPI's CSV files into data-source/pokeapi (for build-encounters.mjs and build-dex.mjs)
// - nuzlocke.app's trainer data into data-source/nuzlocke-app (for build-milestones.mjs)
// - Drayano's ROM hack docs into data-source/hacks (for build-hacks.mjs), from fan-wiki
//   repositories that keep copies of the original documentation
// - Trainer data from the pret decompilations into data-source/decomps (for build-trainers.mjs)
import { mkdirSync, writeFileSync } from "node:fs";

const FILES = [
  "encounters", "encounter_slots", "encounter_methods", "encounter_condition_values",
  "encounter_condition_value_map", "location_areas", "locations", "location_names",
  "location_area_prose", "pokemon", "pokemon_species_names", "pokemon_types", "versions",
  // Pokédex: stats, abilities, catch rates, moves and learnsets
  "pokemon_species", "pokemon_stats", "pokemon_stats_past", "pokemon_types_past",
  "pokemon_abilities", "pokemon_abilities_past", "abilities", "ability_names", "ability_prose",
  "moves", "move_names", "move_changelog", "pokemon_moves", "pokemon_move_methods",
  "version_groups", "natures", "nature_names", "machines",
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
  // Pokédex and trainer changes (for build-dex.mjs and build-milestones.mjs)
  "renegade-platinum-pokemon.txt": ["renegade-platinum-wiki", "Pokemon Changes.txt"],
  "renegade-platinum-trainers.txt": ["renegade-platinum-wiki", "Trainer Pokemon.txt"],
  "renegade-platinum-moves.txt": ["renegade-platinum-wiki", "Move Changes.txt"],
  "renegade-platinum-types.txt": ["renegade-platinum-wiki", "Type Changes.txt"],
  "sgss-pokemon.txt": ["sgss-wiki", "Pokemon Changes.txt"],
  "bbvw2-pokemon.txt": ["bbvw2-redux-wiki", "Pokemon Changes.txt"],
  "bbvw2-moves.txt": ["bbvw2-redux-wiki", "Move Changes.txt"],
  "bbvw2-types.txt": ["bbvw2-redux-wiki", "Type Changes.txt"],
  // Trainers and items by area (for build-area-details.mjs)
  "sgss-trainers.txt": ["sgss-wiki", "Trainer Pokemon.txt"],
  "bbvw2-trainers.txt": ["bbvw2-redux-wiki", "Trainer Changes.txt"],
  "renegade-platinum-items.txt": ["renegade-platinum-wiki", "Item Changes.txt"],
  "sgss-items.txt": ["sgss-wiki", "Item Locations.txt"],
  "bbvw2-items.txt": ["bbvw2-redux-wiki", "Item Changes.txt"],
};
// Blaze Black / Volt White: Drayano's original text docs, kept in the wiki's src/files
const BBVW_DOCS = {
  "bbvw-wild.txt": "Wild Pokemon.txt",
  "bbvw-trainers.txt": "Trainer Rosters.txt",
  "bbvw-pokemon.txt": "Pokemon Changes.txt",
  "bbvw-moves.txt": "Level Up Move Changes.txt",
  "bbvw-items.txt": "Item & Trade Changes.txt",
};
mkdirSync("data-source/hacks", { recursive: true });
for (const [file, [repo, doc]] of Object.entries(HACK_DOCS)) {
  const url = `https://raw.githubusercontent.com/zhenga8533-archive/${repo}/HEAD/data/documentation/${encodeURIComponent(doc)}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${doc}: HTTP ${response.status}`);
  writeFileSync(`data-source/hacks/${file}`, await response.text());
  console.log(`downloaded ${doc}`);
}
for (const [file, doc] of Object.entries(BBVW_DOCS)) {
  const url = `https://raw.githubusercontent.com/zhenga8533-archive/bbvw-wiki/HEAD/src/files/${encodeURIComponent(doc)}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${doc}: HTTP ${response.status}`);
  writeFileSync(`data-source/hacks/${file}`, await response.text());
  console.log(`downloaded ${doc}`);
}

// Elite Redux: the game data ForwardFeed's ER-nextdex (the hack's online dex) compiles from the
// hack's source. GPL-3.0: only facts are read from it, and it isn't in this repository.
const ELITE_REDUX = "https://raw.githubusercontent.com/ForwardFeed/ER-nextdex/main/static/js/data/gameDataV2.65-final.json";
mkdirSync("data-source/hacks/elite-redux", { recursive: true });
{
  const response = await fetch(ELITE_REDUX);
  if (!response.ok) throw new Error(`Elite Redux game data: HTTP ${response.status}`);
  writeFileSync("data-source/hacks/elite-redux/gameData.json", await response.text());
  console.log("downloaded Elite Redux game data");
}

// Lazarus: its author Nemo622's public "Lazarus Data" workbook (a Google Sheet), as .xlsx
const LAZARUS = "https://docs.google.com/spreadsheets/d/1pMw7DLrgIBFWEvCF1pXOEhAl5ksrGZQbS4wasJr7K-Y/export?format=xlsx";
mkdirSync("data-source/hacks/lazarus", { recursive: true });
{
  const response = await fetch(LAZARUS);
  if (!response.ok) throw new Error(`Lazarus workbook: HTTP ${response.status}`);
  writeFileSync("data-source/hacks/lazarus/lazarus-data.xlsx", Buffer.from(await response.arrayBuffer()));
  console.log("downloaded the Lazarus workbook");
}

const NUZLOCKE_APP = "https://raw.githubusercontent.com/domtronn/nuzlocke.app/main/";
mkdirSync("data-source/nuzlocke-app", { recursive: true });
for (const path of ["src/lib/data/league.json", "src/lib/data/routes.json", "src/lib/data/games.json", "LICENSE"]) {
  const response = await fetch(NUZLOCKE_APP + path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  writeFileSync(`data-source/nuzlocke-app/${path.split("/").pop()}`, await response.text());
  console.log(`downloaded ${path}`);
}

// The pret projects (github.com/pret) rebuild the games' source code; their trainer files give
// the exact IVs and the inputs to the natures/genders of trainers' Pokémon in Gen 2–4.
const PRET = "https://raw.githubusercontent.com/pret/";
const DECOMP_FILES = {
  pokegold: ["master", "data/trainers/parties.asm", "data/trainers/dvs.asm"],
  pokecrystal: ["master", "data/trainers/parties.asm", "data/trainers/dvs.asm"],
  pokeruby: ["master", "src/data/trainers_en.h", "src/data/trainer_parties.h", "charmap.txt"],
  pokeemerald: ["master", "src/data/trainers.h", "src/data/trainer_parties.h"],
  pokefirered: ["master", "src/data/trainers.h", "src/data/trainer_parties.h"],
  pokediamond: ["master", "files/poketool/trainer/trdata.json", "include/constants/trainer_classes.h", "arm9/src/trainer_data.c"],
  pokeheartgold: ["master", "files/poketool/trainer/trainers.json", "include/constants/trainer_class.h", "src/trainer_data.c"],
  pokeplatinum: ["main", "generated/trainers.txt", "generated/trainer_classes.txt", "include/data/trainer_class_genders.h"],
};
async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
}
for (const [repo, [branch, ...paths]] of Object.entries(DECOMP_FILES)) {
  for (const path of paths) {
    const out = `data-source/decomps/${repo}/${path}`;
    mkdirSync(out.slice(0, out.lastIndexOf("/")), { recursive: true });
    writeFileSync(out, await fetchText(`${PRET}${repo}/${branch}/${path}`));
  }
  console.log(`downloaded ${repo}`);
}

// Platinum keeps one JSON file per trainer; download them all, a few at a time.
const tree = JSON.parse(await fetchText("https://api.github.com/repos/pret/pokeplatinum/git/trees/main?recursive=1"));
const trainerFiles = tree.tree.map((f) => f.path).filter((p) => /^res\/trainers\/data\/[^/]+\.json$/.test(p));
mkdirSync("data-source/decomps/pokeplatinum/res/trainers/data", { recursive: true });
for (let i = 0; i < trainerFiles.length; i += 20) {
  await Promise.all(
    trainerFiles.slice(i, i + 20).map(async (path) =>
      writeFileSync(`data-source/decomps/pokeplatinum/${path}`, await fetchText(`${PRET}pokeplatinum/main/${path}`)),
    ),
  );
}
console.log(`downloaded ${trainerFiles.length} Platinum trainer files`);

// The names of Pokémon Showdown's trainer sprites (just the list, not the images), so
// build-milestones can pick one for each trainer; see trainer-sprites.mjs.
const SHOWDOWN_TRAINERS = "https://play.pokemonshowdown.com/sprites/trainers/";
const trainerSprites = [...(await fetchText(SHOWDOWN_TRAINERS)).matchAll(/href="([a-z0-9-]+)\.png"/g)].map((m) => m[1]);
mkdirSync("data-source/showdown", { recursive: true });
writeFileSync("data-source/showdown/trainers.txt", [...new Set(trainerSprites)].sort().join("\n") + "\n");
console.log(`listed ${trainerSprites.length} Showdown trainer sprites`);

// Trainers and items on each map (see download-maps.mjs).
await import("./download-maps.mjs");
