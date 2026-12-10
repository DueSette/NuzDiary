// Builds the encounter data the app ships with, from PokéAPI's CSV files.
//
//   npm run data:download   # fetch the CSVs into data-source/pokeapi (git-ignored)
//   npm run data:build      # write src/data/encounters/<game>.json, species.json and species-types.json
//
// Area order comes from scripts/roadmaps/<region>.txt (story order, written by hand).
// This runs at design time only: the app just reads the generated JSON.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { readCsv } from "./pokeapi-csv.mjs";

const SRC = "data-source/pokeapi/";
const OUT = "src/data/encounters/";
const ENGLISH = "9";

// App game id → PokéAPI version identifier, roadmap file and starter choices.
const KANTO_STARTERS = ["Bulbasaur", "Charmander", "Squirtle"];
const JOHTO_STARTERS = ["Chikorita", "Cyndaquil", "Totodile"];
const HOENN_STARTERS = ["Treecko", "Torchic", "Mudkip"];
const SINNOH_STARTERS = ["Turtwig", "Chimchar", "Piplup"];
const UNOVA_STARTERS = ["Snivy", "Tepig", "Oshawott"];
const GAMES = [
  ["red", "red", "kanto", KANTO_STARTERS],
  ["blue", "blue", "kanto", KANTO_STARTERS],
  ["yellow", "yellow", "kanto", ["Pikachu"]],
  ["gold", "gold", "johto", JOHTO_STARTERS],
  ["silver", "silver", "johto", JOHTO_STARTERS],
  ["crystal", "crystal", "johto", JOHTO_STARTERS],
  ["ruby", "ruby", "hoenn", HOENN_STARTERS],
  ["sapphire", "sapphire", "hoenn", HOENN_STARTERS],
  ["emerald", "emerald", "hoenn", HOENN_STARTERS],
  ["firered", "firered", "kanto", KANTO_STARTERS],
  ["leafgreen", "leafgreen", "kanto", KANTO_STARTERS],
  ["diamond", "diamond", "sinnoh", SINNOH_STARTERS],
  ["pearl", "pearl", "sinnoh", SINNOH_STARTERS],
  ["platinum", "platinum", "sinnoh", SINNOH_STARTERS],
  ["heartgold", "heartgold", "johto", JOHTO_STARTERS],
  ["soulsilver", "soulsilver", "johto", JOHTO_STARTERS],
  ["black", "black", "unova", UNOVA_STARTERS],
  ["white", "white", "unova", UNOVA_STARTERS],
  ["black2", "black-2", "unova2", UNOVA_STARTERS],
  ["white2", "white-2", "unova2", UNOVA_STARTERS],
];

// Encounter methods that don't count as finding a Pokémon in an area.
const SKIPPED_METHODS = new Set(["npc-trade", "colosseum-bonus-disc-jpn", "colosseum-bonus-disc-us", "pokemon-ranger", "pokemon-channel-pal", "pokemon-battle-revolution", "new-york-pokecenter-wish-eggs"]);

// How encounter methods are ordered within an area: the usual ways first.
const METHOD_ORDER = [
  "walk", "dark-grass", "grass-spots", "cave-spots", "bridge-spots", "yellow-flowers", "purple-flowers",
  "red-flowers", "rough-terrain", "surf", "surf-spots", "old-rod", "good-rod", "super-rod", "super-rod-spots",
  "rock-smash", "headbutt", "headbutt-low", "headbutt-normal", "headbutt-high", "seaweed", "honey-tree",
  "gift", "gift-egg", "static", "pokeflute",
];
const methodRank = (m) => (METHOD_ORDER.includes(m) ? METHOD_ORDER.indexOf(m) : METHOD_ORDER.length);

// Condition values that are the "normal" state and need no note.
const DEFAULT_CONDITIONS = new Set([
  "swarm-no", "radar-off", "slot2-none", "radio-off", "story-progress-none", "item-none", "other-none",
]);
const TIMES = { "time-morning": "Morning", "time-day": "Day", "time-night": "Night" };
const SEASONS = { "season-spring": "Spring", "season-summer": "Summer", "season-autumn": "Autumn", "season-winter": "Winter" };
const NOTES = {
  "swarm-yes": "Swarm",
  "radar-on": "Poké Radar",
  "radio-hoenn": "Hoenn Sound",
  "radio-sinnoh": "Sinnoh Sound",
  "slot2-ruby": "Ruby in slot 2",
  "slot2-sapphire": "Sapphire in slot 2",
  "slot2-emerald": "Emerald in slot 2",
  "slot2-firered": "FireRed in slot 2",
  "slot2-leafgreen": "LeafGreen in slot 2",
};
// Gifts whose catch PokéAPI doesn't explain, by game and location: when you can get them.
const GIFT_NOTES = {
  emerald: { "littleroot-town": { note: "From Professor Birch once your Hoenn Pokédex is complete", postGame: true } },
};
// Conditions that mean the Pokémon only turns up after the story (the National Pokédex comes
// after the Elite Four). Encounters with one are flagged `postGame`; an area left with nothing
// else moves to the post-game part of the roadmap.
const POST_GAME_CONDITIONS = new Set([
  "story-progress-national-dex", "story-progress-hall-of-fame", "story-progress-beat-elite-four-round-two",
  "story-progress-beat-red", "other-snorlax-11-beat-league", "other-received-kanto-starter",
]);
/** "story-progress-national-dex" → "National dex", for conditions without a hand-written note. */
const humanize = (id) =>
  id.replace(/^(story-progress|other|item)-/, "").replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

// ---------- Load the CSVs ----------
const csv = (name) => readCsv(`${SRC}${name}.csv`);
const versionIds = Object.fromEntries(csv("versions").map((v) => [v.identifier, v.id]));
const methods = Object.fromEntries(csv("encounter_methods").map((m) => [m.id, m.identifier]));
const slots = Object.fromEntries(csv("encounter_slots").map((s) => [s.id, s]));
const areas = Object.fromEntries(csv("location_areas").map((a) => [a.id, a]));
const locations = Object.fromEntries(csv("locations").map((l) => [l.id, l.identifier]));
// Sub-area names, e.g. "Mount Coronet (1F Road 207)" → "1F Route 207". Areas that are the
// whole location (most routes) get none. Floors and sections all count as one Nuzlocke area;
// the sub-area only tells the player where in it a Pokémon is found.
const areaProse = Object.fromEntries(
  csv("location_area_prose").filter((p) => p.local_language_id === ENGLISH).map((p) => [p.location_area_id, p.name]),
);
const areaCountByLocation = {};
for (const a of Object.values(areas)) areaCountByLocation[a.location_id] = (areaCountByLocation[a.location_id] ?? 0) + 1;
function subAreaName(areaId) {
  const area = areas[areaId];
  if (areaCountByLocation[area.location_id] < 2) return "";
  const prose = areaProse[areaId] ?? "";
  const inBrackets = prose.match(/\((.+)\)$/)?.[1];
  const name = (inBrackets ?? (area.identifier.replace(/-/g, " ") || prose)).replace(/\bRoad\b/g, "Route");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const locationNames = Object.fromEntries(
  csv("location_names").filter((n) => n.local_language_id === ENGLISH).map((n) => [locations[n.location_id], n.name]),
);
const conditionValues = Object.fromEntries(csv("encounter_condition_values").map((c) => [c.id, c.identifier]));
const conditionsByEncounter = {};
for (const row of csv("encounter_condition_value_map")) {
  (conditionsByEncounter[row.encounter_id] ??= []).push(conditionValues[row.encounter_condition_value_id]);
}
const speciesNames = Object.fromEntries(
  csv("pokemon_species_names").filter((n) => n.local_language_id === ENGLISH).map((n) => [n.pokemon_species_id, n.name]),
);
const speciesOfPokemon = Object.fromEntries(csv("pokemon").map((p) => [p.id, p.species_id]));
const encounters = csv("encounters");

// ---------- Species list (for autocomplete) ----------
mkdirSync(OUT, { recursive: true });
const species = Object.entries(speciesNames)
  .map(([id, name]) => [Number(id), name])
  .sort((a, b) => a[0] - b[0])
  .map(([, name]) => name);
writeFileSync("src/data/species.json", JSON.stringify(species) + "\n");
console.log(`species.json: ${species.length} species`);

// Types of each species' default form, in the same order as species.json: [["grass","poison"], ...]
const TYPE_NAMES = [
  "", "normal", "fighting", "flying", "poison", "ground", "rock", "bug", "ghost", "steel",
  "fire", "water", "grass", "electric", "psychic", "ice", "dragon", "dark", "fairy",
];
const typesByPokemon = {};
for (const row of csv("pokemon_types")) {
  (typesByPokemon[row.pokemon_id] ??= [])[Number(row.slot) - 1] = TYPE_NAMES[Number(row.type_id)];
}
// Default forms have the same id as their species (1–1025).
const speciesTypes = species.map((_, index) => typesByPokemon[index + 1] ?? []);
writeFileSync("src/data/species-types.json", JSON.stringify(speciesTypes) + "\n");

// ---------- One file per game ----------
const index = {};
for (const [gameId, version, roadmap, starters] of GAMES) {
  const versionId = versionIds[version];
  /** location id → key (species|method|note) → aggregated encounter */
  const byLocation = new Map();
  /** Encounter rates: location|method|conditions → species → summed slot rarity. */
  const rateTables = new Map();

  for (const e of encounters) {
    if (e.version_id !== versionId) continue;
    const slot = slots[e.encounter_slot_id];
    const method = methods[slot.encounter_method_id];
    if (SKIPPED_METHODS.has(method)) continue;
    const location = locations[areas[e.location_area_id].location_id];
    if (location.startsWith("roaming-") || location.startsWith("unknown-")) continue;

    const conditions = conditionsByEncounter[e.id] ?? [];
    const noteParts = conditions
      .filter((c) => !DEFAULT_CONDITIONS.has(c) && !TIMES[c] && !SEASONS[c])
      .map((c) => NOTES[c] ?? humanize(c));
    const giftNote = method === "gift" ? GIFT_NOTES[gameId]?.[location] : undefined;
    if (giftNote) noteParts.push(giftNote.note);
    const afterStory = Boolean(giftNote?.postGame) || conditions.some((c) => POST_GAME_CONDITIONS.has(c));
    const note = [...new Set(noteParts)].join(", ");
    const speciesName = speciesNames[speciesOfPokemon[e.pokemon_id]];
    // Starters get their own "Starter" area, so don't repeat them where they're handed out.
    if (method === "gift" && starters.includes(speciesName)) continue;

    const subArea = subAreaName(e.location_area_id);
    const key = `${speciesName}|${method}|${note}|${subArea}`;
    const perLocation = byLocation.get(location) ?? new Map();
    byLocation.set(location, perLocation);
    const entry = perLocation.get(key) ?? {
      species: speciesName,
      subArea: subArea || undefined,
      areaOrder: Number(e.location_area_id), // keeps a location's floors in PokéAPI's order
      method,
      minLevel: Infinity,
      maxLevel: 0,
      rate: 0,
      note,
      ...(afterStory && { postGame: true }),
      times: new Set(),
      seasons: new Set(),
    };
    perLocation.set(key, entry);
    entry.minLevel = Math.min(entry.minLevel, Number(e.min_level));
    entry.maxLevel = Math.max(entry.maxLevel, Number(e.max_level));
    for (const c of conditions) {
      if (TIMES[c]) entry.times.add(TIMES[c]);
      if (SEASONS[c]) entry.seasons.add(SEASONS[c]);
    }

    const tableKey = `${e.location_area_id}|${method}|${conditions.sort().join(",")}`;
    const table = rateTables.get(tableKey) ?? new Map();
    rateTables.set(tableKey, table);
    table.set(key, (table.get(key) ?? 0) + Number(slot.rarity));
  }
  // A species' rate is its best chance in any one sub-area and condition (e.g. at night).
  for (const [tableKey, table] of rateTables) {
    const location = locations[areas[tableKey.split("|")[0]].location_id];
    for (const [key, rate] of table) {
      const entry = byLocation.get(location).get(key);
      entry.rate = Math.max(entry.rate, rate);
    }
  }

  // Position of each sub-area within its location, in the order PokéAPI lists them.
  const subAreaOrder = new Map();
  for (const [location, perLocation] of byLocation) {
    const names = [...perLocation.values()].sort((a, b) => a.areaOrder - b.areaOrder).map((x) => x.subArea ?? "");
    subAreaOrder.set(location, [...new Set(names)]);
  }
  const subAreaRank = (entry, location) => subAreaOrder.get(location).indexOf(entry.subArea ?? "");

  // Order the areas: roadmap first, then everything else by lowest level.
  const order = [];
  // Areas from the "# Post-game" line on (and any not in the roadmap) are flagged, so story
  // battles aren't placed among them and the app can show them apart.
  const postGame = new Set();
  let inPostGame = false;
  for (const line of readFileSync(`scripts/roadmaps/${roadmap}.txt`, "utf8").split("\n")) {
    if (/^#\s*post-game/i.test(line.trim())) inPostGame = true;
    const id = line.replace(/#.*/, "").trim();
    if (id && !order.includes(id)) order.push(id);
    if (id && inPostGame) postGame.add(id);
  }
  const minLevel = (id) => Math.min(...[...byLocation.get(id).values()].map((x) => x.minLevel));
  const listed = order.filter((id) => byLocation.has(id));
  const unlisted = [...byLocation.keys()].filter((id) => !order.includes(id)).sort((a, b) => minLevel(a) - minLevel(b));

  const areasOut = [
    {
      id: "starter",
      name: "Starter",
      encounters: starters.map((s) => ({ species: s, method: "gift", minLevel: 5, maxLevel: 5 })),
    },
    ...[...listed, ...unlisted].map((id) => ({
      id,
      name: locationNames[id] ?? id,
      ...((postGame.has(id) || unlisted.includes(id)) && { postGame: true }),
      encounters: [...byLocation.get(id).values()]
        .sort((a, b) => a.areaOrder - b.areaOrder)
        .map(({ times, seasons, rate, areaOrder: _, ...rest }) => {
          const notes = [rest.note];
          if (times.size > 0 && times.size < 3) notes.push([...times].join("/"));
          if (seasons.size > 0 && seasons.size < 4) notes.push([...seasons].join("/"));
          const out = { ...rest, note: notes.filter(Boolean).join(", ") || undefined };
          if (rest.method !== "gift" && rest.method !== "static" && rate > 0) out.rate = rate;
          return out;
        })
        // Stable sort: floors stay in order, and within each floor by method, then by chance.
        .sort(
          (a, b) =>
            subAreaRank(a, id) - subAreaRank(b, id) ||
            methodRank(a.method) - methodRank(b.method) ||
            (b.rate ?? 0) - (a.rate ?? 0),
        ),
    })),
  ];

  // A story area where everything needs the post-game moves there, ahead of the rest of it.
  const onlyAfterStory = areasOut.filter((a) => !a.postGame && a.id !== "starter" && a.encounters.every((e) => e.postGame));
  for (const area of onlyAfterStory) {
    areasOut.splice(areasOut.indexOf(area), 1);
    const firstPostGame = areasOut.findIndex((a) => a.postGame);
    areasOut.splice(firstPostGame < 0 ? areasOut.length : firstPostGame, 0, { ...area, postGame: true });
  }
  if (onlyAfterStory.length) console.log(`  ${gameId}: moved to post-game: ${onlyAfterStory.map((a) => a.id).join(", ")}`);

  const data = { gameId, source: "PokéAPI", areas: areasOut };
  writeFileSync(`${OUT}${gameId}.json`, JSON.stringify(data) + "\n");
  const missing = order.filter((id) => !byLocation.has(id));
  console.log(
    `${gameId}.json: ${areasOut.length} areas (${unlisted.length} not in roadmap: ${unlisted.join(", ") || "-"})`,
  );
  index[gameId] = missing.length;
}
