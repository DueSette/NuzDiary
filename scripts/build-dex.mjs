// Builds a Pokédex for each game and ROM hack: species (types, base stats, abilities, catch
// rate, gender ratio), moves (type, category, power, accuracy, PP), ability descriptions and
// learnsets, all as they were in that game rather than as they are today.
//
//   npm run data:download   # PokéAPI CSVs and Drayano's "Pokémon Changes" docs
//   npm run data:build      # writes src/data/dex/<dex>.json and src/data/learnsets/<dex>.json
//
// PokéAPI stores current values plus "past" tables (pokemon_stats_past, move_changelog...), so
// each value is rolled back to the game's generation. ROM hacks start from a base and then
// apply their docs' changes.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { readCsv } from "./pokeapi-csv.mjs";
import { makeSpeciesResolver, readSeaglassTable } from "./seaglass-doc.mjs";
import { hasKaizoDocs, KAIZO_DIR, makeMoveNamer, readCsv as readKaizoCsv } from "./platinum-kaizo-docs.mjs";
import { clean as lazarusText, hasLazarus, lazarus, LAZARUS_SOURCE, nationalName as lazarusNational } from "./lazarus-data.mjs";
import { ER_SOURCE, abilityName as erAbility, eliteRedux, erSpecies, genderRate as erGenderRate, hasEliteRedux, moveName as erMove } from "./elite-redux-data.mjs";

const csv = (name) => readCsv(`data-source/pokeapi/${name}.csv`);
const english = (rows, idKey) =>
  Object.fromEntries(rows.filter((r) => r.local_language_id === "9").map((r) => [r[idKey], r.name]));

const TYPE_NAMES = [
  "", "normal", "fighting", "flying", "poison", "ground", "rock", "bug", "ghost", "steel",
  "fire", "water", "grass", "electric", "psychic", "ice", "dragon", "dark", "fairy",
];
// Before Gen 4, whether a move was physical or special depended only on its type.
const SPECIAL_TYPES = new Set(["fire", "water", "grass", "electric", "psychic", "ice", "dragon", "dark"]);
const MAX_SPECIES = { 1: 151, 2: 251, 3: 386, 4: 493, 5: 649, 6: 721, 7: 809, 8: 905, 9: 1025 };

const species = JSON.parse(readFileSync("src/data/species.json", "utf8"));
const versionGroups = Object.fromEntries(csv("version_groups").map((v) => [v.identifier, v]));
const vgById = Object.fromEntries(csv("version_groups").map((v) => [v.id, v]));

// ---------- Moves ----------
const moveNames = english(csv("move_names"), "move_id");
const moves = csv("moves");
const moveChanges = csv("move_changelog");

/** Every move that existed by `vg`, with its values as they were in that version group. */
function movesAt(vg) {
  const order = Number(vg.order);
  const result = {};
  for (const move of moves) {
    if (Number(move.generation_id) > Number(vg.generation_id) || Number(move.id) > 10000) continue;
    const values = { type_id: move.type_id, power: move.power, pp: move.pp, accuracy: move.accuracy };
    // A changelog row holds the values from *before* its version group, so the earliest change
    // after this game is the one that tells what the move was like here.
    const later = moveChanges
      .filter((c) => c.move_id === move.id && Number(vgById[c.changed_in_version_group_id].order) > order)
      .sort((a, b) => vgById[a.changed_in_version_group_id].order - vgById[b.changed_in_version_group_id].order);
    for (const field of Object.keys(values)) {
      const change = later.find((c) => c[field] !== "");
      if (change) values[field] = change[field];
    }
    const type = TYPE_NAMES[Number(values.type_id)];
    let category = ["", "status", "physical", "special"][Number(move.damage_class_id)];
    if (category !== "status" && Number(vg.generation_id) < 4) category = SPECIAL_TYPES.has(type) ? "special" : "physical";
    const entry = { type, category };
    if (values.power) entry.power = Number(values.power);
    if (values.accuracy) entry.accuracy = Number(values.accuracy);
    if (values.pp) entry.pp = Number(values.pp);
    result[moveNames[move.id]] = entry;
  }
  return result;
}

// ---------- Species ----------
const speciesRows = Object.fromEntries(csv("pokemon_species").map((s) => [s.id, s]));
const abilityNames = english(csv("ability_names"), "ability_id");
const abilityGen = Object.fromEntries(csv("abilities").map((a) => [a.id, Number(a.generation_id)]));
const abilityText = Object.fromEntries(
  csv("ability_prose").filter((p) => p.local_language_id === "9").map((p) => [p.ability_id, p.short_effect]),
);

/** Groups rows by pokemon_id. */
const byPokemon = (rows) => {
  const map = {};
  for (const row of rows) (map[row.pokemon_id] ??= []).push(row);
  return map;
};
const stats = byPokemon(csv("pokemon_stats"));
const statsPast = byPokemon(csv("pokemon_stats_past"));
const types = byPokemon(csv("pokemon_types"));
const typesPast = byPokemon(csv("pokemon_types_past"));
const abilities = byPokemon(csv("pokemon_abilities"));
const abilitiesPast = byPokemon(csv("pokemon_abilities_past"));

/**
 * The "past" tables say "up to and including generation N it was this", so the value for
 * generation `gen` comes from the earliest past row at or after it, or else today's value.
 */
function pastFor(rows = [], gen, key) {
  const candidates = rows.filter((r) => Number(r.generation_id) >= gen && (!key || key(r)));
  if (!candidates.length) return undefined;
  const first = Math.min(...candidates.map((r) => Number(r.generation_id)));
  return candidates.filter((r) => Number(r.generation_id) === first);
}

/** [hp, atk, def, spa, spd, spe]; Gen 1's single Special counts as both special stats. */
function statsAt(id, gen) {
  const value = (statId) =>
    Number((pastFor(statsPast[id], gen, (r) => r.stat_id === statId) ?? stats[id].filter((r) => r.stat_id === statId))[0]?.base_stat);
  const result = [1, 2, 3, 4, 5, 6].map((s) => value(String(s)));
  if (gen === 1) {
    const special = value("9") || result[3];
    result[3] = result[4] = special;
  }
  return result;
}

function typesAt(id, gen) {
  const rows = pastFor(typesPast[id], gen) ?? types[id];
  return rows.sort((a, b) => a.slot - b.slot).map((r) => TYPE_NAMES[Number(r.type_id)]);
}

/** [name, isHidden] pairs. No abilities before Gen 3, no hidden abilities before Gen 5. */
function abilitiesAt(id, gen) {
  if (gen < 3) return [];
  const result = [];
  for (const slot of ["1", "2", "3"]) {
    const row = pastFor(abilitiesPast[id], gen, (r) => r.slot === slot)?.[0] ?? abilities[id].find((r) => r.slot === slot);
    if (!row?.ability_id || abilityGen[row.ability_id] > gen) continue;
    if (row.is_hidden === "1" && gen < 5) continue;
    const name = abilityNames[row.ability_id];
    if (!result.some(([n]) => n === name)) result.push(row.is_hidden === "1" ? [name, true] : [name]);
  }
  return result;
}

/** The base Pokédex: every species up to the game's generation, with values from `statGen`. */
function speciesAt(maxGen, statGen = maxGen) {
  const result = {};
  for (let id = 1; id <= MAX_SPECIES[maxGen]; id++) {
    const row = speciesRows[id];
    result[species[id - 1]] = {
      dex: id,
      types: typesAt(id, statGen),
      stats: statsAt(id, statGen),
      abilities: abilitiesAt(id, statGen),
      catchRate: Number(row.capture_rate),
      // Eighths that are female; -1 for genderless
      genderRate: Number(row.gender_rate),
    };
  }
  return result;
}

// ---------- Learnsets ----------
const METHODS = { 1: "level", 2: "egg", 3: "tutor", 4: "machine" };
const pokemonMoves = csv("pokemon_moves");

function learnsetsAt(vg, maxGen) {
  const result = {};
  for (const row of pokemonMoves) {
    if (row.version_group_id !== vg.id) continue;
    const id = Number(row.pokemon_id);
    const method = METHODS[row.pokemon_move_method_id];
    if (id > MAX_SPECIES[maxGen] || !method) continue;
    const learnset = (result[species[id - 1]] ??= { level: [], machine: [], tutor: [], egg: [] });
    const name = moveNames[row.move_id];
    if (method === "level") learnset.level.push([Number(row.level), name]);
    else if (!learnset[method].includes(name)) learnset[method].push(name);
  }
  for (const learnset of Object.values(result)) {
    learnset.level.sort((a, b) => a[0] - b[0]);
    for (const m of ["machine", "tutor", "egg"]) learnset[m].sort();
  }
  return result;
}

// ---------- ROM hack changes ----------
const normalize = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Maps a doc's spelling of a move or ability ("ThunderPunch", "Mud Slap") to PokéAPI's. */
function makeResolver(names, label, unknown) {
  const byKey = new Map(names.map((n) => [normalize(n), n]));
  const aliases = { hijumpkick: "High Jump Kick", vicegrip: "Vise Grip", feintattack: "Feint Attack", faintattack: "Feint Attack" };
  return (raw) => {
    const name = raw.trim();
    const found = byKey.get(normalize(name)) ?? (aliases[normalize(name)] && byKey.get(normalize(aliases[normalize(name)])));
    if (!found) unknown.add(`${label} "${name}"`);
    return found ?? name;
  };
}

/** Splits Drayano-style docs ("001 - Bulbasaur" + "Section:" blocks) into sections per species. */
function drayanoSections(text) {
  const result = {};
  let current = null, section = null;
  for (const line of text.split(/\r?\n/)) {
    const head = line.match(/^(\d{3}) - (.+)$/);
    if (head) {
      current = result[Number(head[1])] = {};
      section = null;
      continue;
    }
    if (!current) continue;
    const heading = line.match(/^([A-Z][A-Za-z ]+?)((?: \([^)]*\))*):$/);
    if (heading) {
      const tags = heading[2];
      // Forme-specific sections aren't the default form; Classic-only ones aren't the default patch.
      section = /Forme|Classic/.test(tags) ? null : (current[heading[1]] = []);
      continue;
    }
    if (line.startsWith("=")) section = null;
    else if (section && line.trim()) section.push(line.trim());
  }
  return result;
}

const newValue = (lines) => lines.find((l) => l.startsWith("New"))?.replace(/^New\s+/, "");
const stripMarks = (s) => s.replace(/\(!+\)|\[\*\]|\(Complete only\)/g, "").trim();

/** Applies a Renegade Platinum / Redux "Pokémon Changes" doc. */
function applyDrayanoDoc(dex, learnsets, text, { hiddenThirdSlot, resolveMove, resolveAbility }) {
  for (const [number, sections] of Object.entries(drayanoSections(text))) {
    const name = species[number - 1];
    const entry = dex[name];
    if (!entry) continue;
    if (sections.Ability) {
      const list = newValue(sections.Ability)?.split(" / ").map((a) => a.trim()) ?? [];
      const result = [];
      list.forEach((ability, index) => {
        if (ability === "None" || ability === "-" || result.some(([n]) => n === ability)) return;
        const resolved = resolveAbility(ability.replace(/\*$/, ""));
        result.push(hiddenThirdSlot && index === 2 ? [resolved, true] : [resolved]);
      });
      if (result.length) entry.abilities = result;
    }
    const statLine = sections["Base Stats"] && newValue(sections["Base Stats"]);
    if (statLine) {
      const numbers = statLine.match(/\d+/g).map(Number);
      if (numbers.length >= 6) entry.stats = numbers.slice(0, 6);
    }
    const typeLine = sections.Type && newValue(sections.Type);
    if (typeLine) entry.types = typeLine.split(" / ").map((t) => t.trim().toLowerCase());
    const catchRate = sections["Catch Rate"] && newValue(sections["Catch Rate"]);
    if (catchRate) entry.catchRate = Number(catchRate);

    const learnset = (learnsets[name] ??= { level: [], machine: [], tutor: [], egg: [] });
    if (sections["Level Up"]) {
      learnset.level = sections["Level Up"]
        .map((l) => l.match(/^(\d+) - (.+)$/))
        .filter(Boolean)
        .map(([, level, move]) => [Number(level), resolveMove(stripMarks(move))]);
    }
    for (const line of sections.Moves ?? []) {
      const tm = line.match(/compatible with [TH]M\d+, ([^.]+)\./);
      const tutor = line.match(/compatible with (.+?) from the Move Tutor/);
      if (tm) addOnce(learnset.machine, resolveMove(stripMarks(tm[1])));
      else if (tutor) addOnce(learnset.tutor, resolveMove(stripMarks(tutor[1])));
    }
  }
}

/** Applies Sacred Gold / Storm Silver's "+ Ability: ..." style doc. */
function applySgssDoc(dex, learnsets, text, { resolveMove, resolveAbility }) {
  let name = null;
  for (const line of text.split(/\r?\n/)) {
    const head = line.match(/^#(\d{3}) /);
    if (head) {
      name = species[Number(head[1]) - 1];
      continue;
    }
    const change = name && line.match(/^\+ ([A-Za-z ]+): (.+)$/);
    if (!change) continue;
    const [, kind, value] = change;
    const entry = dex[name];
    const learnset = (learnsets[name] ??= { level: [], machine: [], tutor: [], egg: [] });
    if (kind === "Ability") {
      // "Hustle {1}" replaces the first ability; without braces it's added as a second one.
      for (const part of value.split(", ")) {
        const m = part.match(/^(.+?)(?: \{(\d)\})?$/);
        const ability = [resolveAbility(m[1])];
        if (m[2]) entry.abilities[Number(m[2]) - 1] = ability;
        else if (!entry.abilities.some(([n]) => n === ability[0])) entry.abilities.push(ability);
      }
    } else if (kind === "Level Up Moves") {
      // "Sludge (17)" is added, "Flame Wheel {25}" replaces the move at 25, "Gust [1]" moves Gust to 1.
      for (const m of value.matchAll(/([^,]+?) ([({[])(\d+)[)}\]]/g)) {
        const move = resolveMove(m[1].trim());
        const level = Number(m[3]);
        if (m[2] === "{") learnset.level = learnset.level.filter(([l]) => l !== level);
        if (m[2] === "[") learnset.level = learnset.level.filter(([, n]) => n !== move);
        learnset.level.push([level, move]);
      }
      learnset.level.sort((a, b) => a[0] - b[0]);
    } else if (kind === "Stat Change") {
      const order = ["HP", "Attack", "Defense", "Special Attack", "Special Defense", "Speed"];
      for (const m of value.matchAll(/([A-Za-z ]+?) \((\d+)\)/g)) {
        const index = order.indexOf(m[1].trim());
        if (index >= 0) entry.stats[index] = Number(m[2]);
      }
    } else if (kind === "Type Change") {
      const after = value.split(">>")[1];
      if (after) entry.types = after.split("/").map((t) => t.trim().toLowerCase());
    } else if (kind === "TM") {
      for (const m of value.matchAll(/[TH]M\d+ \(([^)]+)\)/g)) addOnce(learnset.machine, resolveMove(m[1]));
    }
  }
}

function addOnce(list, value) {
  if (!list.includes(value)) list.push(value);
}

/** "Old Move   New Move" tables in the hacks' Move Changes docs. */
function moveReplacements(text) {
  const section = text.split(/Move Replacements/)[1]?.split(/\n={5,}/)[1] ?? text.split(/Move Replacements/)[1] ?? "";
  const pairs = {};
  for (const line of section.split(/\r?\n/)) {
    const m = line.match(/^([A-Z][A-Za-z' -]+?)\s{2,}([A-Z][A-Za-z' -]+?)\s*$/);
    if (m && m[1] !== "Old Move") pairs[m[1]] = m[2];
  }
  return pairs;
}

/** Swaps replaced moves throughout a learnset (e.g. Renegade Platinum's Twister → Hurricane). */
function replaceMoves(learnsets, pairs) {
  const swap = (move) => pairs[move] ?? move;
  for (const learnset of Object.values(learnsets)) {
    learnset.level = learnset.level.map(([level, move]) => [level, swap(move)]);
    for (const m of ["machine", "tutor", "egg"]) learnset[m] = [...new Set(learnset[m].map(swap))];
  }
}

// ---------- Write ----------
const DEX_DIR = "src/data/dex/";
const LEARNSET_DIR = "src/data/learnsets/";
mkdirSync(DEX_DIR, { recursive: true });
mkdirSync(LEARNSET_DIR, { recursive: true });

/** `own`: descriptions of a hack's own abilities, which PokéAPI doesn't have */
function abilityTexts(dex, own = {}, preferOwn = false) {
  const ids = Object.fromEntries(Object.entries(abilityNames).map(([id, name]) => [name, id]));
  const used = new Set(Object.values(dex).flatMap((s) => [...s.abilities.map(([n]) => n), ...(s.innates ?? [])]));
  const text = (n) => (preferOwn ? own[n] ?? abilityText[ids[n]] : abilityText[ids[n]] ?? own[n]) ?? "";
  return Object.fromEntries([...used].sort().map((n) => [n, text(n)]));
}

/**
 * Learnsets are the bulk of the data, so moves are stored as indexes into one list:
 * { moves: ["Tackle", ...], species: { Bulbasaur: { level: [1, 0, 3, 5, ...], machine: [...] } } }
 * where `level` is flat [level, move, level, move...] pairs. See src/data/dex.ts for the reader.
 */
function compactLearnsets(learnsets) {
  const moveList = [];
  const indexes = new Map();
  const index = (move) => {
    if (!indexes.has(move)) indexes.set(move, moveList.push(move) - 1);
    return indexes.get(move);
  };
  const compact = {};
  for (const [name, l] of Object.entries(learnsets)) {
    compact[name] = {
      level: l.level.flatMap(([level, move]) => [level, index(move)]),
      machine: l.machine.map(index),
      tutor: l.tutor.map(index),
      egg: l.egg.map(index),
    };
  }
  return { moves: moveList, species: compact };
}

function write(id, { generation, dex, moveTable, learnsets, source, ownAbilities, preferOwnAbilities }) {
  writeFileSync(
    `${DEX_DIR}${id}.json`,
    JSON.stringify({ source, generation, species: dex, moves: moveTable, abilities: abilityTexts(dex, ownAbilities, preferOwnAbilities) }) + "\n",
  );
  writeFileSync(`${LEARNSET_DIR}${id}.json`, JSON.stringify(compactLearnsets(learnsets)) + "\n");
  const kb = (s) => Math.round(Buffer.byteLength(JSON.stringify(s)) / 1024);
  console.log(`${id}: ${Object.keys(dex).length} species, ${Object.keys(moveTable).length} moves, ${kb(dex)} KB dex, ${kb(compactLearnsets(learnsets))} KB learnsets`);
}

const VANILLA = [
  "red-blue", "yellow", "gold-silver", "crystal", "ruby-sapphire", "emerald", "firered-leafgreen",
  "diamond-pearl", "platinum", "heartgold-soulsilver", "black-white", "black-2-white-2",
  "x-y", "omega-ruby-alpha-sapphire", "sun-moon", "ultra-sun-ultra-moon",
];
for (const id of VANILLA) {
  const vg = versionGroups[id];
  const gen = Number(vg.generation_id);
  write(id, { source: "PokéAPI", generation: gen, dex: speciesAt(gen), moveTable: movesAt(vg), learnsets: learnsetsAt(vg, gen) });
}

// Sword/Shield: only the Pokémon the games have (those with a learnset there), up to Calyrex.
{
  const vg = versionGroups["sword-shield"];
  const learnsets = learnsetsAt(vg, 8);
  const dex = Object.fromEntries(Object.entries(speciesAt(8)).filter(([name, s]) => s.dex <= 898 && learnsets[name]));
  write("sword-shield", { source: "PokéAPI", generation: 8, dex, moveTable: movesAt(vg), learnsets });
}
// Scarlet/Violet: only the Pokémon the games have (those with a learnset there, DLC included).
{
  const vg = versionGroups["scarlet-violet"];
  const learnsets = learnsetsAt(vg, 9);
  const dex = Object.fromEntries(Object.entries(speciesAt(9)).filter(([name]) => learnsets[name]));
  write("scarlet-violet", { source: "PokéAPI", generation: 9, dex, moveTable: movesAt(vg), learnsets });
}
// Brilliant Diamond/Shining Pearl: Pokémon up to Arceus, with Gen 8's stats, types and abilities.
{
  const vg = versionGroups["brilliant-diamond-shining-pearl"];
  write("brilliant-diamond-shining-pearl", { source: "PokéAPI", generation: 8, dex: speciesAt(4, 8), moveTable: movesAt(vg), learnsets: learnsetsAt(vg, 4) });
}

const unknown = new Set();
const hackDoc = (name) => readFileSync(`data-source/hacks/${name}`, "utf8");

// Renegade Platinum: Platinum, with Ultra Sun/Ultra Moon stats, types (Fairy included) and move
// values, plus its own changes. Abilities stay Platinum's unless the doc changes them.
{
  const vg = versionGroups.platinum;
  const dex = speciesAt(4);
  const modern = speciesAt(4, 7);
  for (const [name, entry] of Object.entries(dex)) Object.assign(entry, { stats: modern[name].stats, types: modern[name].types });
  const moveTable = movesAt(versionGroups["ultra-sun-ultra-moon"]);
  const learnsets = learnsetsAt(vg, 4);
  replaceMoves(learnsets, moveReplacements(hackDoc("renegade-platinum-moves.txt")));
  applyDrayanoDoc(dex, learnsets, hackDoc("renegade-platinum-pokemon.txt"), {
    hiddenThirdSlot: false,
    resolveMove: makeResolver(Object.keys(moveTable), "Renegade Platinum move", unknown),
    resolveAbility: makeResolver(Object.values(abilityNames), "Renegade Platinum ability", unknown),
  });
  write("renegade-platinum", { source: "PokéAPI + Drayano's docs", generation: 4, dex, moveTable, learnsets });
}

// Platinum Kaizo: its own Pokédex, from the community docs (see platinum-kaizo-docs.mjs): every
// species' stats, types, abilities, catch rate and gender ratio, its move list (some moves are
// replaced, like Comet Punch by "Weather Ball Water"), and level-up and TM learnsets. Forms
// (Rotom's, Deoxys's) aren't in the Pokédex, as in the other hacks'. Tutor and egg moves aren't
// documented, so there are none.
if (hasKaizoDocs()) {
  const rows = (name) => readKaizoCsv(`${KAIZO_DIR}${name}.csv`);
  const number = (cell) => Number(String(cell).match(/^-?\d+/)?.[0] ?? 0);
  const moveName = makeMoveNamer(Object.values(moveNames));
  const abilityName = makeMoveNamer(Object.values(abilityNames));
  const dex = speciesAt(4);
  for (const r of rows("Personal").slice(1)) {
    const id = Number(r[0]);
    if (!(id >= 1 && id <= MAX_SPECIES[4])) continue;
    const types = [...new Set([r[9], r[10]].map((t) => t.toLowerCase()))];
    const abilities = [...new Set([r[21], r[22]].filter((a) => a && a !== "-"))].map((a) => [abilityName(a)]);
    const gender = Number(r[15]);
    Object.assign(dex[species[id - 1]], {
      types,
      stats: [2, 3, 4, 5, 6, 7].map((i) => number(r[i])),
      abilities,
      catchRate: number(r[11]),
      genderRate: gender === 255 ? -1 : Math.round((gender / 254) * 8),
    });
  }
  const moveTable = {};
  // Move numbers whose move Kaizo replaced (Rollout's became Accelerock), for naming a save's moves
  const vanillaMoves = JSON.parse(readFileSync("src/data/moveNames.json", "utf8"));
  const squash = (s) => (s ?? "").toLowerCase().replace(/[^a-z]/g, "");
  const replaced = {};
  for (const r of rows("Moves").slice(1)) {
    if (!/[A-Za-z]/.test(r[1]) || r[1] === "-") continue;
    const slot = Number(r[0]), name = moveName(r[1]);
    if (slot >= 1 && squash(name) !== squash(vanillaMoves[slot - 1])) replaced[slot] = name;
    const entry = { type: r[5].toLowerCase(), category: r[3].toLowerCase() };
    if (number(r[4]) > 0) entry.power = number(r[4]);
    if (number(r[6]) > 0) entry.accuracy = number(r[6]);
    if (number(r[7]) > 0) entry.pp = number(r[7]);
    moveTable[moveName(r[1])] = entry;
  }
  const learnsets = {};
  for (const r of rows("Level-Up_Learnsets").slice(1)) {
    const id = Number(r[0]);
    if (!(id >= 1 && id <= MAX_SPECIES[4])) continue;
    const level = [];
    for (let i = 2; i + 1 < r.length; i += 2) if (r[i].trim()) level.push([Number(r[i + 1]), moveName(r[i])]);
    learnsets[species[id - 1]] = { level: level.sort((a, b) => a[0] - b[0]), machine: [], tutor: [], egg: [] };
  }
  const tm = rows("TM_Learnsets");
  const machines = tm[1].map((m) => m && moveName(m));
  for (const r of tm.slice(2)) {
    const id = Number(r[0]);
    if (!learnsets[species[id - 1]] || !(id >= 1)) continue;
    learnsets[species[id - 1]].machine = machines.filter((m, i) => i >= 2 && m && r[i] === "TRUE").sort();
  }
  write("platinum-kaizo", { source: "Platinum Kaizo Docs", generation: 4, dex, moveTable, learnsets });
  writeFileSync("src/data/replacedMoves.json", JSON.stringify({ "platinum-kaizo": replaced }, null, 2) + "\n");
  console.log(`platinum-kaizo: ${Object.keys(replaced).length} replaced move numbers`);
} else {
  console.log("Skipping Platinum Kaizo: its docs aren't in data-source/hacks/platinum-kaizo/");
}

// Sacred Gold / Storm Silver: HeartGold/SoulSilver plus the doc's additions.
{
  const vg = versionGroups["heartgold-soulsilver"];
  const dex = speciesAt(4);
  const moveTable = movesAt(vg);
  const learnsets = learnsetsAt(vg, 4);
  applySgssDoc(dex, learnsets, hackDoc("sgss-pokemon.txt"), {
    resolveMove: makeResolver(Object.keys(moveTable), "SGSS move", unknown),
    resolveAbility: makeResolver(Object.values(abilityNames), "SGSS ability", unknown),
  });
  write("sacred-gold-storm-silver", { source: "PokéAPI + Drayano's docs", generation: 4, dex, moveTable, learnsets });
}

// Blaze Black 2 / Volt White 2 Redux (Complete): Sword/Shield stats, types, abilities (with
// hidden ones) and move values, then the doc's changes. Some replacement moves are from
// Legends: Arceus, so those move values come from there.
{
  const vg = versionGroups["black-2-white-2"];
  const dex = speciesAt(5, 8);
  const moveTable = { ...movesAt(versionGroups["legends-arceus"]), ...movesAt(versionGroups["sword-shield"]) };
  const learnsets = learnsetsAt(vg, 5);
  replaceMoves(learnsets, moveReplacements(hackDoc("bbvw2-moves.txt")));
  applyDrayanoDoc(dex, learnsets, hackDoc("bbvw2-pokemon.txt"), {
    hiddenThirdSlot: true,
    resolveMove: makeResolver(Object.keys(moveTable), "Redux move", unknown),
    resolveAbility: makeResolver(Object.values(abilityNames), "Redux ability", unknown),
  });
  write("bbvw2-redux", { source: "PokéAPI + Drayano's docs", generation: 5, dex, moveTable, learnsets });
}

// Blaze Black / Volt White: Black/White plus Drayano's original docs. "Pokemon Changes" lists
// every Pokémon's two abilities, and new types and stats ("HP: 52  70": old, then new) and TM,
// HM and tutor additions where they changed. "Level Up Move Changes" marks each learnset line
// "+" (new), "-" (replaces the move learned at that level) or "=" (same move, new level), and
// starts with the moves whose power, accuracy, type or PP changed.
function applyBbvwDocs(dex, learnsets, moveTable, pokemonText, movesText, { resolveMove, resolveAbility }) {
  const STATS = ["HP", "Attack", "Defense", "Special Attack", "Special Defense", "Speed"];
  const headed = (text, apply) => {
    let names = [];
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (line.startsWith("#")) {
        names = [...line.matchAll(/#(\d{3})/g)].map((m) => species[Number(m[1]) - 1]).filter((n) => dex[n]);
        continue;
      }
      for (const name of names) apply(name, line);
    }
  };
  headed(pokemonText, (name, line) => {
    const entry = dex[name];
    const learnset = (learnsets[name] ??= { level: [], machine: [], tutor: [], egg: [] });
    const field = line.match(/^([A-Za-z .]+): (.+)$/);
    if (!field) return;
    const [, key, value] = field;
    if (key === "Ability One" || key === "Ability Two") {
      const hidden = entry.abilities.filter(([, h]) => h);
      const own = entry.abilities.filter(([, h]) => !h);
      own[key === "Ability One" ? 0 : 1] = [resolveAbility(value)];
      const regular = own.filter((a, i) => a && own.findIndex((b) => b?.[0] === a[0]) === i);
      // A hidden ability that's now a regular one isn't listed twice
      entry.abilities = [...regular, ...hidden.filter(([h]) => !regular.some(([r]) => r === h))];
    } else if (key === "Type") entry.types = value.split(" / ").map((t) => t.trim().toLowerCase());
    else if (STATS.includes(key)) entry.stats[STATS.indexOf(key)] = Number(value.match(/\d+/g).at(-1));
    else if (key === "TM" || key === "HM") {
      for (const m of value.matchAll(/[TH]M\d+,? ([A-Z][A-Za-z' -]+?)(?=,| and |\.|$)/g)) addOnce(learnset.machine, resolveMove(m[1]));
    } else if (key === "Tutor") {
      for (const move of value.replace(/^Can now learn /, "").replace(/\.$/, "").split(/, | and /)) addOnce(learnset.tutor, resolveMove(move));
    }
  });
  const [general, perSpecies] = movesText.split(/^Key$/m);
  for (const m of general.matchAll(/• (.+?) (?:is|are) now (.+)$/gm)) {
    const [, subject, change] = m;
    // "Fire, Water and Grass Pledge" → each Pledge
    const parts = subject.split(/, | and /);
    const last = parts.at(-1).split(" ");
    const names = parts.length > 1 && last.length > 1 ? parts.map((p, i) => (i < parts.length - 1 ? `${p} ${last.at(-1)}` : p)) : parts;
    for (const name of names.map(resolveMove)) {
      const move = moveTable[name];
      if (!move) continue;
      const power = change.match(/(\d+) power/), accuracy = change.match(/(\d+)% accura/), type = change.match(/^(\w+)-type/), pp = change.match(/(\d+) PP/);
      if (power) move.power = Number(power[1]);
      if (accuracy) move.accuracy = Number(accuracy[1]);
      if (type) move.type = type[1].toLowerCase();
      if (pp) move.pp = Number(pp[1]);
    }
  }
  headed(perSpecies, (name, line) => {
    const m = line.match(/^([+=-]) Level (\d+) [-–] (.+)$/);
    if (!m) return;
    const [, mark, levelText, moveText] = m;
    const level = Number(levelText), move = resolveMove(moveText);
    const learnset = (learnsets[name] ??= { level: [], machine: [], tutor: [], egg: [] });
    if (mark === "=") learnset.level = learnset.level.filter(([, n]) => n !== move);
    if (mark === "-") {
      const at = learnset.level.findIndex(([l]) => l === level);
      if (at !== -1) learnset.level.splice(at, 1);
    }
    learnset.level.push([level, move]);
    learnset.level.sort((a, b) => a[0] - b[0]);
  });
}
{
  const vg = versionGroups["black-white"];
  const dex = speciesAt(5);
  const moveTable = movesAt(vg);
  const learnsets = learnsetsAt(vg, 5);
  applyBbvwDocs(dex, learnsets, moveTable, hackDoc("bbvw-pokemon.txt"), hackDoc("bbvw-moves.txt"), {
    resolveMove: makeResolver(Object.keys(moveTable), "BBVW move", unknown),
    resolveAbility: makeResolver(Object.values(abilityNames), "BBVW ability", unknown),
  });
  write("blaze-black-volt-white", { source: "PokéAPI + Drayano's docs", generation: 5, dex, moveTable, learnsets });
}

// Elite Redux: its own stats, types, three abilities, three innate abilities (always active) and
// learnsets for every species, from its game data (see elite-redux-data.mjs). Forms (Mega,
// Redux, regional) aren't separate entries, as in the other Pokédexes. The data has no catch
// rates: the official ones are used, and Elite Redux's own Pokémon have none (0, shown as unknown).
if (hasEliteRedux()) {
  const er = eliteRedux();
  const TYPES = er.typeT.map((t) => t.toLowerCase());
  const CATEGORY = { PHYSICAL: "physical", SPECIAL: "special", STATUS: "status", HITS_DEF: "special", HITS_SPDEF: "physical" };
  const moveTable = {};
  for (const move of er.moves.slice(1)) {
    if (!move.name || moveTable[move.name]) continue;
    const entry = { type: TYPES[move.types[0]], category: CATEGORY[er.splitT[move.split]] ?? "physical" };
    if (move.pwr > 1) entry.power = move.pwr;
    if (move.acc) entry.accuracy = move.acc;
    if (move.pp) entry.pp = move.pp;
    moveTable[move.name] = entry;
  }
  const national = speciesAt(9);
  const dex = {};
  const learnsets = {};
  er.species.forEach((s, index) => {
    if (!index) return;
    const { species: name, form, national: isNational } = erSpecies(index);
    if (form || dex[name]) return;
    const abilities = [...new Set(s.stats.abis.map(erAbility).filter((a) => a && a !== "None" && a !== "-------"))].map((a) => [a]);
    const innates = [...new Set(s.stats.inns.map(erAbility).filter((a) => a && a !== "None" && a !== "-------"))];
    dex[name] = {
      dex: isNational ? national[name]?.dex ?? 0 : 0, // the hack numbers its own past the National Pokédex: none
      types: [...new Set(s.stats.types.map((t) => TYPES[t]))],
      stats: s.stats.base,
      abilities,
      ...(innates.length && { innates }),
      catchRate: isNational ? national[name]?.catchRate ?? 0 : 0,
      genderRate: erGenderRate(s.stats.gender),
    };
    const moves = (list) => [...new Set(list.map(erMove).filter(Boolean))];
    learnsets[name] = {
      level: s.levelUpMoves.map(({ lv, id }) => [lv, erMove(id)]).filter(([, m]) => m),
      machine: moves(s.TMHMMoves),
      tutor: moves(s.tutor),
      egg: moves(s.eggMoves),
    };
  });
  const own = Object.fromEntries(er.abilities.filter((a) => a.name).map((a) => [a.name, a.desc]));
  write("elite-redux", { source: ER_SOURCE, generation: 9, dex, moveTable, learnsets, ownAbilities: own, preferOwnAbilities: true });
} else {
  console.log("Skipping Elite Redux: its game data isn't in data-source/hacks/elite-redux/");
}

// Lazarus: stats, types, abilities and learnsets from its author's workbook (its "Pokemon Data"
// sheet, see lazarus-data.mjs). Rows are named as in the game ("Hisuian Voltorb"); each gives
// the National Pokédex number, so the species' own row is the one named after it, and forms
// (regional, Mega) aren't separate entries, as in the other Pokédexes. Catch rates and gender
// ratios are the official ones; moves are Scarlet/Violet's.
if (hasLazarus()) {
  const rows = lazarus().get("Pokemon Data");
  const groups = rows.find((row) => row?.includes("LEVEL - UP MOVES"));
  const header = rows.find((row) => row?.[0] === "Name");
  const [LEVEL, EGG, TM, TUTOR] = ["LEVEL - UP MOVES", "EGG MOVES", "TM/HM MOVES", "MOVE TUTOR MOVES"].map((label) => groups.indexOf(label));
  const END = header.indexOf("Sprite #");
  const CATCH_RATE = header.indexOf("Catch Rate");
  const national = speciesAt(9);
  const moveTable = movesAt(versionGroups["scarlet-violet"]);
  // Move names as the workbook spells them → the official ones ("U-Turn" → "U-turn");
  // misspellings by hand. The two moves Lazarus makes up keep their names.
  const moveKey = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const official = new Map(Object.keys(moveTable).map((name) => [moveKey(name), name]));
  const TYPOS = { mysicalfire: "Mystical Fire", seebbomb: "Seed Bomb", extransensory: "Extrasensory", oktazooka: "Octazooka", bonemarang: "Bonemerang", accupressure: "Acupressure" };
  const move = (name) => official.get(moveKey(name)) ?? TYPOS[moveKey(name)] ?? name;
  const isMove = (cell) => /^[A-Za-z][A-Za-z' -]+$/.test(cell) && cell !== "Incompatible";
  const cells = (row, from, to) => row.slice(from, to).filter(Boolean).map(lazarusText);
  const dex = {};
  const learnsets = {};
  for (const row of rows.slice(2)) {
    const number = Number(row?.[1]);
    const name = number > 0 && lazarusNational(number);
    // Only the species' own row: "Oricorio Baile" and "Basculin Red" stand for theirs
    if (!name || dex[name] || (lazarusText(row[0]) !== name && rows.some((r) => lazarusText(r?.[0] ?? "") === name))) continue;
    const officialSpecies = national[name];
    const abilities = [row[26], row[27]].filter(Boolean).map((a) => [lazarusText(a)]);
    if (row[28] && !abilities.some(([a]) => a === lazarusText(row[28]))) abilities.push([lazarusText(row[28]), true]);
    dex[name] = {
      dex: number,
      types: [row[3], row[4]].filter(Boolean).map((t) => t.toLowerCase()),
      stats: row.slice(5, 11).map(Number),
      abilities: abilities.filter(([a], i) => abilities.findIndex(([b]) => b === a) === i),
      catchRate: Number(row[CATCH_RATE]) || officialSpecies?.catchRate || 0,
      genderRate: officialSpecies?.genderRate ?? -1,
    };
    const moves = (from, to) => [...new Set(cells(row, from, to).map((m) => m.replace(/^[TH]M\d+\s*-\s*/, "")).filter(isMove).map(move))];
    learnsets[name] = {
      // "1, Scratch"
      level: cells(row, LEVEL, EGG).map((cell) => cell.split(/,\s*/)).filter(([level, m]) => Number(level) >= 0 && m && isMove(m)).map(([level, m]) => [Number(level), move(m)]),
      egg: moves(EGG, TM),
      // "TM01 - Wish"
      machine: moves(TM, TUTOR),
      tutor: moves(TUTOR, END),
    };
  }
  // Its "Moves" sheet describes every ability as Lazarus has it (columns "Abilities", "Description")
  const movesSheet = lazarus().get("Moves");
  const abilityHeader = movesSheet.find((row) => row?.includes("Abilities"));
  const [ABILITY, TEXT] = [abilityHeader.indexOf("Abilities"), abilityHeader.indexOf("Description")];
  const own = Object.fromEntries(movesSheet.filter((row) => row?.[ABILITY] && row[TEXT] && row !== abilityHeader).map((row) => [lazarusText(row[ABILITY]), lazarusText(row[TEXT])]));
  write("lazarus", { source: LAZARUS_SOURCE, generation: 9, dex, moveTable, learnsets, ownAbilities: own, preferOwnAbilities: true });
} else {
  console.log("Skipping Lazarus: its workbook isn't in data-source/hacks/lazarus/");
}

// ROM hacks with no machine-readable Pokémon changes (see scripts/build-app-hacks.mjs): the
// species up to their newest generation, with that generation's official values. Their own
// changes aren't known, and their learnsets differ, so they get none rather than wrong ones.
for (const [id, { maxGen, versionGroup }] of Object.entries({
  "rising-ruby-sinking-sapphire": { maxGen: 6, versionGroup: "omega-ruby-alpha-sapphire" },
  "radical-red": { maxGen: 9, versionGroup: "scarlet-violet" },
  unbound: { maxGen: 8, versionGroup: "sword-shield" },
  // Gen 1–3 Pokémon, but Gen 4 moves and the physical/special split
  "emerald-kaizo": { maxGen: 3, versionGroup: "heartgold-soulsilver" },
  // Gen 1–3 Pokémon; its trainers know later moves (Roost)
  "new-generations": { maxGen: 3, versionGroup: "heartgold-soulsilver" },
  // Mostly Gen 1–5, with Kalos's starters and some Megas
  glazed: { maxGen: 6, versionGroup: "x-y" },
  // Up to Gen 8 (Dreepy); its own Hoenn forms and new Pokémon aren't known
  "blazing-emerald": { maxGen: 8, versionGroup: "sword-shield" },
})) {
  write(id, {
    source: "PokéAPI (official values: the hack's own changes aren't included)",
    generation: maxGen,
    dex: speciesAt(maxGen),
    moveTable: movesAt(versionGroups[versionGroup]),
    learnsets: {},
  });
}

// Inclement Emerald: the hack's own species (types, base stats, abilities), moves and level-up
// learnsets, read from its source (github.com/BuffelSaft/pokeemerald, released "rebalanced"
// build) by the Inclement calc's scripts/build-data.mjs, whose JSON goes in
// data-source/hacks/inclement/source-data/ (git-ignored). Only those facts are used; the
// repository has no licence. TM, tutor and egg moves come from three more of its files (below).
// Catch rates aren't in the source data, so they're the official ones.
{
  const DIR = "data-source/hacks/inclement/source-data/";
  const read = (name) => JSON.parse(readFileSync(`${DIR}${name}.json`, "utf8"));
  if (!existsSync(`${DIR}species.json`)) {
    console.log("inclement-emerald: no source data, using official values");
    write("inclement-emerald", {
      source: "PokéAPI (official values: the hack's own changes aren't included)",
      generation: 7,
      dex: speciesAt(7),
      moveTable: movesAt(versionGroups["ultra-sun-ultra-moon"]),
      learnsets: {},
    });
  } else {
    const ownSpecies = read("species"), ownMoves = read("moves"), ownAbilities = read("abilities"), ownLearnsets = read("learnsets");
    // The game's names are cut to fit its text boxes ("WtrCmpaction"), so names come from the
    // constants (ABILITY_WATER_COMPACTION) matched to PokéAPI's identifiers, or else spelled out
    const official = (rows, names) => new Map(rows.map((r) => [normalize(r.identifier), names[r.id]]));
    const officialMoves = official(moves, moveNames);
    const officialAbilities = official(csv("abilities"), abilityNames);
    const spelledOut = (constant, prefix) =>
      constant.slice(prefix.length).toLowerCase().split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
    const moveName = (c) => officialMoves.get(normalize(c.slice(5))) ?? spelledOut(c, "MOVE_");
    const abilityName = (c) => officialAbilities.get(normalize(c.slice(8))) ?? spelledOut(c, "ABILITY_");

    const moveTable = {};
    for (const [constant, m] of Object.entries(ownMoves)) {
      if (constant === "MOVE_NONE") continue;
      const entry = { type: m.type.toLowerCase(), category: m.category.toLowerCase() };
      if (m.power) entry.power = m.power;
      if (m.accuracy) entry.accuracy = m.accuracy;
      if (m.pp) entry.pp = m.pp;
      moveTable[moveName(constant)] = entry;
    }

    // Base forms only: they're numbered 1-898 in National Pokédex order, forms after
    const nameOf = {};
    const dex = {};
    for (const [constant, s] of Object.entries(ownSpecies)) {
      if (s.id > 898 || s.id !== s.dexNum || !species[s.id - 1]) continue;
      const name = (nameOf[constant] = species[s.id - 1]);
      const abilities = [];
      s.abilities.forEach((c, slot) => {
        if (!c || c === "ABILITY_NONE") return;
        const ability = abilityName(c);
        if (!abilities.some(([n]) => n === ability)) abilities.push(slot === 2 ? [ability, true] : [ability]);
      });
      dex[name] = {
        dex: s.id,
        types: [...new Set(s.types.map((t) => t.toLowerCase()))],
        stats: ["hp", "atk", "def", "spa", "spd", "spe"].map((k) => s.baseStats[k]),
        abilities,
        catchRate: Number(speciesRows[s.id]?.capture_rate ?? 45),
        // The source gives percent female, null for genderless
        genderRate: s.genderRatio === null ? -1 : Math.round(s.genderRatio / 12.5),
      };
    }

    const learnsets = {};
    for (const [constant, moves] of Object.entries(ownLearnsets)) {
      if (!nameOf[constant]) continue;
      learnsets[nameOf[constant]] = { level: moves.map(([level, move]) => [level, moveName(move)]), machine: [], tutor: [], egg: [] };
    }
    const learnsetOf = (constant) => nameOf[constant] && (learnsets[nameOf[constant]] ??= { level: [], machine: [], tutor: [], egg: [] });
    const notMoves = new Set();
    const checked = (move) => (moveTable[move] ? move : (notMoves.add(move), move));

    // TM/HM, tutor and egg moves: src/data/pokemon/{tmhm_learnsets,tutor_learnsets,egg_moves}.h,
    // downloaded to data-source/hacks/inclement/source/. Read as text, not compiled.
    const SOURCE = "data-source/hacks/inclement/source/";
    const text = (name) => (existsSync(`${SOURCE}${name}.h`) ? readFileSync(`${SOURCE}${name}.h`, "utf8") : null);
    // The released build has REBALANCED_VERSION on: keep #ifdef branches, drop their #else ones
    const rebalanced = (code) => code.replace(/#ifdef REBALANCED_VERSION([\s\S]*?)(?:#else[\s\S]*?)?#endif/g, "$1");

    // Each species lists its TMs and HMs by item, e.g. TMHM1(TM22_SOLARBEAM): the move is the item's name
    const tmhm = text("tmhm_learnsets");
    for (const [, constant, body] of tmhm ? tmhm.matchAll(/\[(SPECIES_\w+)\]\s*=\s*TMHM_LEARNSET\s*\(([\s\S]*?)\),?\s*(?=\[SPECIES_|\};)/g) : []) {
      const l = learnsetOf(constant);
      if (!l) continue;
      for (const [, move] of body.matchAll(/TMHM[12]\((?:TM|HM)\d+_(\w+)\)/g)) addOnce(l.machine, checked(moveName(`MOVE_${move}`)));
    }

    // Tutors: gTutorMoves lists the moves in order; each species has a bit per move (word by word)
    const tutor = text("tutor_learnsets");
    if (tutor) {
      const [list, table] = tutor.split("sTutorLearnsets");
      const tutorMoves = [...list.matchAll(/=\s*(MOVE_\w+)/g)].map(([, m]) => moveName(m));
      for (const [, constant, words] of table.matchAll(/\[(SPECIES_\w+)\]\s*=\s*\{([^}]*)\}/g)) {
        const l = learnsetOf(constant);
        if (!l) continue;
        words.split(",").map((w) => Number(w.trim())).forEach((word, i) => {
          for (let bit = 0; bit < 32; bit++) if (word & (1 << bit) && tutorMoves[i * 32 + bit]) addOnce(l.tutor, checked(tutorMoves[i * 32 + bit]));
        });
      }
    }

    // egg_moves(SPECIES, MOVE_..., MOVE_...)
    const egg = text("egg_moves");
    for (const [, species, body] of egg ? rebalanced(egg).matchAll(/egg_moves\((\w+),([\s\S]*?)\)/g) : []) {
      const l = learnsetOf(`SPECIES_${species}`);
      if (!l) continue;
      for (const [move] of body.matchAll(/MOVE_\w+/g)) addOnce(l.egg, checked(moveName(move)));
    }
    for (const l of Object.values(learnsets)) for (const m of ["machine", "tutor", "egg"]) l[m].sort();
    if (notMoves.size) console.log(`inclement-emerald: moves not in its move list: ${[...notMoves].join(", ")}`);

    const own = Object.fromEntries(Object.entries(ownAbilities).map(([c, a]) => [abilityName(c), a.desc]));
    write("inclement-emerald", {
      source: "Inclement Emerald's source (BuffelSaft/pokeemerald); catch rates from PokéAPI",
      generation: 8,
      dex,
      moveTable,
      learnsets,
      ownAbilities: own,
    });
  }
}

// Emerald Seaglass: built on pokeemerald-expansion, so modern (Gen 9) values, with the types
// from its documentation's Pokémon table (many are changed). Only the Pokémon in the hack: the
// table's, plus the Applin and Tinkatink lines described below it. Its stat changes aren't
// documented, and its movesets are its own take on Ultra Sun/Ultra Moon's, so no learnsets.
{
  const table = readSeaglassTable();
  if (table) {
    const all = speciesAt(9);
    const resolve = makeSpeciesResolver(species);
    const dex = {};
    for (const row of table) dex[resolve(row.name)] = { ...all[resolve(row.name)], types: row.types };
    for (const name of ["Applin", "Flapple", "Appletun", "Dipplin", "Hydrapple", "Tinkatink", "Tinkatuff", "Tinkaton"]) dex[name] = all[name];
    const sorted = Object.fromEntries(Object.entries(dex).sort(([, a], [, b]) => a.dex - b.dex));
    write("emerald-seaglass", {
      source: "PokéAPI + Emerald Seaglass's documentation (types)",
      generation: 9,
      dex: sorted,
      moveTable: movesAt(versionGroups["ultra-sun-ultra-moon"]),
      learnsets: {},
    });
  }
}

if (unknown.size) console.log(`\nNames not found (kept as written):\n  ${[...unknown].join("\n  ")}`);
