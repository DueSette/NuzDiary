// Builds the trainers and items found in each area, for the roadmap, from the map event files
// of the pret decompilations (data-source/decomps, see download-maps.mjs).
//
//   npm run data:download   # also fetches the map files
//   npm run data:build      # also writes src/data/area-details/<game>.json
//
// Each game keeps its maps differently, but the idea is the same: every map names the place it
// belongs to (a landmark or map section, the same name the game shows on screen), which is
// matched to an area of the encounter data; then its objects give the trainers standing there
// and the item balls lying around, and its background events give the hidden items.
//
// Covers the official Gen 1–4 games except Diamond/Pearl (whose map events the decompilation
// keeps in binary only). ROM hacks come from Drayano's docs instead (see "ROM hacks" below):
// their trainers by area, and their items, on top of the base game's where the docs only list
// what changed.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { eliteRedux, erSpecies, hasEliteRedux, mapName as erMapName } from "./elite-redux-data.mjs";
import { decompTrainers, makeSpeciesLookup } from "./decomp-trainers.mjs";
import { readPdfText, toLines } from "./pdf-text.mjs";
import { readXlsx } from "./xlsx-text.mjs";
import { makeSpeciesResolver } from "./seaglass-doc.mjs";
import { readWalkthroughTeams } from "./seaglass-walkthrough.mjs";
import { runAndBunParties, RUN_AND_BUN_TRAINERS } from "./run-and-bun-sets.mjs";

const ROOT = "data-source/decomps/";
const OUT = "src/data/area-details/";
const read = (path) => readFileSync(ROOT + path, "utf8");
const list = (dir) => (existsSync(ROOT + dir) ? readdirSync(ROOT + dir) : []);
const speciesList = JSON.parse(readFileSync("src/data/species.json", "utf8"));
const lookup = makeSpeciesLookup(speciesList);

// ---------- Names ----------

/** "Mt. Moon", "MT_MOON", "MtMoon" → "mtmoon", for matching places across sources. */
const key = (text) =>
  text
    .replace(/é/g, "e")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
/** "BUG_CATCHER" → "Bug Catcher" */
const titleCase = (constant) =>
  constant
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");

// Item constants that don't title-case into their usual English name.
const ITEM_NAMES = {
  POKE_BALL: "Poké Ball", POKE_DOLL: "Poké Doll", PP_UP: "PP Up", PP_MAX: "PP Max", HP_UP: "HP Up",
  TINYMUSHROOM: "Tiny Mushroom", TINY_MUSHROOM: "Tiny Mushroom", BIG_MUSHROOM: "Big Mushroom",
  BIGMUSHROOM: "Big Mushroom", PARLYZ_HEAL: "Paralyze Heal", PARALYZE_HEAL: "Paralyze Heal",
  ELIXER: "Elixir", MAX_ELIXER: "Max Elixir", BRIGHTPOWDER: "Bright Powder", SILVERPOWDER: "Silver Powder",
  NEVERMELTICE: "Never-Melt Ice", NEVER_MELT_ICE: "Never-Melt Ice", TWISTEDSPOON: "Twisted Spoon",
  BLACKGLASSES: "Black Glasses", BLACKBELT: "Black Belt", DEEPSEATOOTH: "Deep Sea Tooth",
  DEEPSEASCALE: "Deep Sea Scale", KINGS_ROCK: "King's Rock", THUNDERSTONE: "Thunder Stone",
  GUARD_SPEC: "Guard Spec.", SS_TICKET: "S.S. Ticket", S_S_TICKET: "S.S. Ticket", MOOMOO_MILK: "Moomoo Milk",
  DEVON_GOODS: "Devon Goods", SILPH_SCOPE: "Silph Scope", ITEMFINDER: "Itemfinder", EXP_SHARE: "Exp. Share",
  EXP_ALL: "Exp. All", SECRET_POTION: "SecretPotion", MIRACLE_SEED: "Miracle Seed", SOFT_SAND: "Soft Sand",
  ENERGYPOWDER: "Energy Powder", HEAL_POWDER: "Heal Powder", NUGGET: "Nugget", X_ACCURACY: "X Accuracy",
  X_SP_ATK: "X Sp. Atk", X_SPECIAL: "X Special", X_SP_DEF: "X Sp. Def", BERRY_JUICE: "Berry Juice",
  LAVA_COOKIE: "Lava Cookie", OLD_GATEAU: "Old Gateau", RAGECANDYBAR: "Rage Candy Bar", MAX_REPEL: "Max Repel",
  PSNCUREBERRY: "PSNCureBerry", PRZCUREBERRY: "PRZCureBerry", ICE_BERRY: "Ice Berry", MINT_BERRY: "Mint Berry",
  MIRACLEBERRY: "MiracleBerry", MYSTERYBERRY: "MysteryBerry", GOLD_BERRY: "Gold Berry", BITTER_BERRY: "Bitter Berry",
  SILK_SCARF: "Silk Scarf", UP_GRADE: "Up-Grade", UPGRADE: "Up-Grade", DRAGON_SCALE: "Dragon Scale",
  HEART_SCALE: "Heart Scale", SHOAL_SALT: "Shoal Salt", SHOAL_SHELL: "Shoal Shell", ODD_KEYSTONE: "Odd Keystone",
};
/** Item constant ("ITEM_PP_UP", "TM_MEGA_PUNCH", "ITEM_TM01_FOCUS_PUNCH", "tm09") → display name. */
function itemName(constant) {
  const c = constant.replace(/^ITEM_/, "").toUpperCase();
  const machine = c.match(/^(TM|HM)_?(\d+)?_?(.*)$/);
  if (machine && (machine[2] || machine[3])) {
    return [machine[1] + (machine[2] ?? ""), machine[3] ? titleCase(machine[3]) : ""].filter(Boolean).join(" ");
  }
  return ITEM_NAMES[c] ?? titleCase(c);
}

// Trainer classes that don't title-case into their in-game name.
const CLASS_NAMES = {
  COOLTRAINERM: "Cooltrainer", COOLTRAINERF: "Cooltrainer", COOLTRAINER_M: "Cooltrainer", COOLTRAINER_F: "Cooltrainer",
  JR_TRAINER_M: "Jr. Trainer", JR_TRAINER_F: "Jr. Trainer", POKEFANM: "Pokéfan", POKEFANF: "Pokéfan",
  POKEFAN_M: "Pokéfan", POKEFAN_F: "Pokéfan", GRUNTM: "Rocket Grunt", GRUNTF: "Rocket Grunt", ROCKET: "Rocket Grunt",
  SWIMMERM: "Swimmer", SWIMMERF: "Swimmer", SWIMMER_M: "Swimmer", SWIMMER_F: "Swimmer", PSYCHIC_T: "Psychic",
  POKEMANIAC: "PokéManiac", POKEMANIAC_: "PokéManiac", BLACKBELT_T: "Black Belt", BLACKBELT: "Black Belt",
  CUE_BALL: "Cue Ball", SUPER_NERD: "Super Nerd", BIRD_KEEPER: "Bird Keeper", BUG_CATCHER: "Bug Catcher",
  KIMONO_GIRL: "Kimono Girl", SCHOOLBOY: "Schoolboy", OFFICER: "Officer", TEACHER: "Teacher", TWINS: "Twins",
  SKIER: "Skier", BOARDER: "Boarder", POKE_FAN_M: "Pokéfan", POKE_FAN_F: "Pokéfan", POKEMON_BREEDER: "Pokémon Breeder",
  POKEMON_RANGER: "Pokémon Ranger", POKEMON_RANGER_M: "Pokémon Ranger", POKEMON_RANGER_F: "Pokémon Ranger",
  PKMN_BREEDER: "Pokémon Breeder", PKMN_RANGER: "Pokémon Ranger", TEAM_AQUA: "Team Aqua", TEAM_MAGMA: "Team Magma",
  AQUA_ADMIN: "Aqua Admin", MAGMA_ADMIN: "Magma Admin", TEAM_ROCKET: "Team Rocket", TEAM_GALACTIC: "Galactic Grunt",
  GALACTIC_GRUNT: "Galactic Grunt", GRUNT_M: "Galactic Grunt", GRUNT_F: "Galactic Grunt", POKEFAN: "Pokéfan",
  POKE_FAN: "Pokéfan", POKE_KID: "Poké Kid", POKE_MANIAC: "PokéManiac", SR_AND_JR: "Sr. and Jr.", SIS_AND_BRO: "Sis and Bro",
  BELLE_AND_PA: "Belle & Pa", PI: "PI", EXECUTIVEM: "Rocket Executive", EXECUTIVEF: "Rocket Executive",
  ROCKET_GRUNT: "Rocket Grunt", TEAM_ROCKET_GRUNT: "Rocket Grunt", TEAM_ROCKET: "Rocket Grunt", TEAM_ROCKET_F: "Rocket Grunt", RICH_BOY: "Rich Boy", RUIN_MANIAC: "Ruin Maniac",
};
/** "TRAINER_CLASS_BUG_CATCHER", "TRAINERCLASS_YOUNGSTER", "OPP_LASS" → "Bug Catcher", "Youngster", "Lass" */
function className(constant) {
  // HeartGold/SoulSilver mark classes kept from Gold/Silver with "_GS"
  const c = constant.replace(/^(TRAINER_CLASS_|TRAINERCLASS_|OPP_)/, "").replace(/_GS$/, "");
  if (CLASS_NAMES[c]) return CLASS_NAMES[c];
  // "ACE_TRAINER_SNOW_FEMALE", "SWIMMER_M", "COOLTRAINER_2" → the class without its variant
  const base = c.replace(/_(MALE|FEMALE|M|F|\d)$/, "").replace(/_SNOW$/, "");
  return CLASS_NAMES[base] ?? titleCase(base);
}

/** A trainer's class and name together: "Youngster Joey"; "Galactic Grunt" for a grunt named "Male Grunt". */
function trainerLabel(classConstant, person) {
  const cls = classConstant ? className(classConstant) : "";
  // Gen 2–3 names are in capitals ("JO & ZOE"); the DS games' are already written properly.
  const name = (person ?? "").trim().replace(/[A-Z]+/g, (w) => (person === person.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w));
  if (!name || key(name) === key(cls)) return cls || name;
  if (cls && key(name.split(" ").pop()) === key(cls.split(" ").pop())) return cls;
  return [cls, name].filter(Boolean).join(" ");
}

// ---------- Places ----------

/**
 * Picks the area a place name belongs to: the area of that exact name, else the longest area
 * name it starts with ("MtMoonB2F" → "Mt. Moon", "CeruleanGym" → "Cerulean City").
 */
function makeAreaMatcher(areas) {
  const exact = new Map();
  const prefixes = [];
  for (const area of areas) {
    if (area.id === "starter") continue;
    const k = key(area.name);
    exact.set(k, area.id);
    const variants = new Set([k, k.replace(/^sea/, ""), k.replace(/(city|town|island)$/, ""), k.replace(/^(kanto|johto|hoenn|sinnoh)/, "")]);
    for (const v of variants) if (v.length >= 4) prefixes.push([v, area.id]);
  }
  prefixes.sort((a, b) => b[0].length - a[0].length);
  return (place) => {
    const k = key(place);
    return exact.get(k) ?? prefixes.find(([v]) => k.startsWith(v))?.[1] ?? null;
  };
}

// ---------- Gen 1 ----------

/** Red/Blue and Yellow: trainers are a class and an index into that class's parties. */
function gen1(repo) {
  // "YoungsterData:" then one "db level, species..., 0" or "db $FF, level, species, ..., 0" per trainer
  const parties = {};
  let current = null;
  for (const line of read(`${repo}/data/trainers/parties.asm`).split("\n")) {
    const label = line.match(/^(\w+)Data:/);
    if (label) {
      current = parties[key(label[1])] = [];
      continue;
    }
    const db = current && line.match(/^\s*db\s+(.+?)\s*(;.*)?$/);
    if (!db) continue;
    const parts = db[1].split(",").map((s) => s.trim()).filter((s) => s !== "0");
    const mons = [];
    if (parts[0] === "$FF") {
      for (let i = 1; i + 1 < parts.length; i += 2) mons.push([lookup(parts[i + 1])?.name, Number(parts[i])]);
    } else {
      for (const s of parts.slice(1)) mons.push([lookup(s)?.name, Number(parts[0])]);
    }
    current.push(mons.filter(([s]) => s));
  }

  // Hidden items: "hidden_events_for ROUTE_9" then "hidden_event x, y, HiddenItems, ETHER"
  const hidden = {};
  let map = null;
  for (const line of read(`${repo}/data/events/hidden_events.asm`).split("\n")) {
    const head = line.match(/hidden_events_for\s+(\w+)/);
    if (head) map = key(head[1]);
    const item = map && line.match(/hidden_event\s+\d+,\s*\d+,\s*HiddenItems,\s*(\w+)/);
    if (item) (hidden[map] ??= []).push(item[1]);
  }

  const maps = [];
  for (const file of list(`${repo}/data/maps/objects`)) {
    const text = read(`${repo}/data/maps/objects/${file}`);
    const name = file.replace(/\.asm$/, "");
    const trainers = [];
    const items = [];
    for (const m of text.matchAll(/object_event\s+([^\n;]+)/g)) {
      const args = m[1].split(",").map((s) => s.trim());
      if (args[2] === "SPRITE_POKE_BALL" && args[6]) items.push({ name: itemName(args[6]) });
      else if (args[6]?.startsWith("OPP_") && args[7]) {
        const party = parties[key(args[6].slice(4))]?.[Number(args[7]) - 1];
        if (party?.length) trainers.push({ name: className(args[6]), className: args[6], mons: party });
      }
    }
    for (const item of hidden[key(name.replace(/([a-z])([A-Z0-9])/g, "$1_$2"))] ?? []) items.push({ name: itemName(item), hidden: true });
    maps.push({ place: name, trainers, items });
  }
  return maps;
}

// ---------- Gen 2 ----------

function gen2(repo, dexId) {
  // Trainer constants: "trainerclass YOUNGSTER" then "const JOEY1", "const MIKEY"... (1-based)
  const index = {};
  let cls = null;
  let n = 0;
  for (const line of read(`${repo}/constants/trainer_constants.asm`).split("\n")) {
    const head = line.match(/^\s*trainerclass\s+(\w+)/);
    if (head) [cls, n] = [head[1], 0];
    const c = cls && line.match(/^\s*const\s+(\w+)/);
    if (c) index[`${cls}/${c[1]}`] = ++n;
  }
  const dex = JSON.parse(readFileSync(`src/data/dex/${dexId}.json`, "utf8"));
  const parties = new Map(decompTrainers(dexId, speciesList, dex).map((t) => [`${t.className}/${t.index}`, t]));

  // "map Route30, TILESET_JOHTO, ROUTE, LANDMARK_ROUTE_30, ..." → each map's landmark
  const landmarks = Object.fromEntries(
    [...read(`${repo}/data/maps/maps.asm`).matchAll(/^\s*map\s+(\w+),\s*\w+,\s*\w+,\s*LANDMARK_(\w+)/gm)].map((m) => [m[1], m[2]]),
  );

  const maps = [];
  for (const file of list(`${repo}/maps`)) {
    const text = read(`${repo}/maps/${file}`);
    const name = file.replace(/\.asm$/, "");
    const body = (label) => text.split(new RegExp(`^${label}:`, "m"))[1]?.split(/^\S/m)[0] ?? "";
    const trainers = [];
    const items = [];
    for (const m of text.matchAll(/object_event\s+([^\n;]+)/g)) {
      const args = m[1].split(",").map((s) => s.trim());
      const [type, script] = [args[9], args[11]];
      if (type === "OBJECTTYPE_TRAINER") {
        const t = body(script).match(/trainer\s+(\w+),\s*(\w+)/);
        const trainer = t && parties.get(`${t[1]}/${index[`${t[1]}/${t[2]}`]}`);
        if (trainer?.mons.length) {
          trainers.push({ name: trainerLabel(t[1], trainer.trainerName), className: t[1], mons: trainer.mons.map((mon) => [mon.species, mon.level]) });
        }
      } else if (type === "OBJECTTYPE_ITEMBALL") {
        const item = body(script).match(/itemball\s+(\w+)/);
        if (item) items.push({ name: itemName(item[1]) });
      }
    }
    for (const m of text.matchAll(/bg_event\s+\d+,\s*\d+,\s*BGEVENT_ITEM,\s*(\w+)/g)) {
      const item = body(m[1]).match(/hiddenitem\s+(\w+)/);
      if (item) items.push({ name: itemName(item[1]), hidden: true });
    }
    maps.push({ place: landmarks[name] ?? name, trainers, items });
  }
  return maps;
}

// ---------- Gen 3 ----------

/**
 * @param parties For a hack: its own trainers by id ({ className, name, mons, relative }),
 *   in place of the game's.
 */
function gen3(repo, dexId, itemScriptsFile, parties) {
  const dex = JSON.parse(readFileSync(`src/data/dex/${dexId}.json`, "utf8"));
  // A hack's own trainers (see parties) replace the game's
  const trainersById = parties ?? new Map(decompTrainers(dexId, speciesList, dex).map((t) => [t.id, t]));
  // "Route104_EventScript_ItemPokeBall::\n\tfinditem ITEM_POKE_BALL"
  const itemScripts = existsSync(`${ROOT}${repo}/${itemScriptsFile}`)
    ? Object.fromEntries([...read(`${repo}/${itemScriptsFile}`).matchAll(/^(\w+)::?\s*\n\s*\w+\s+(ITEM_\w+)/gm)].map((m) => [m[1], m[2]]))
    : {};
  // Scripts kept outside the map folders (FireRed's route trainers)
  const shared = existsSync(`${ROOT}${repo}/data/scripts/trainers.inc`) ? read(`${repo}/data/scripts/trainers.inc`) : "";
  const maps = [];
  for (const dir of list(`${repo}/data/maps`)) {
    if (!existsSync(`${ROOT}${repo}/data/maps/${dir}/map.json`)) continue;
    const map = JSON.parse(read(`${repo}/data/maps/${dir}/map.json`));
    const scripts = existsSync(`${ROOT}${repo}/data/maps/${dir}/scripts.inc`) ? read(`${repo}/data/maps/${dir}/scripts.inc`) : "";
    const body = (label) =>
      [scripts, shared].map((text) => text.split(new RegExp(`^${label}::?`, "m"))[1]?.split(/^\w+::?/m)[0]).find(Boolean) ?? "";
    const trainers = [];
    const items = [];
    for (const o of map.object_events ?? []) {
      if (o.trainer_type && o.trainer_type !== "TRAINER_TYPE_NONE" && o.trainer_type !== "0") {
        const id = body(o.script).match(/trainerbattle\w*\s+(?:TRAINER_BATTLE_\w+,\s*)?(TRAINER_\w+)/)?.[1];
        const trainer = id && trainersById.get(id);
        if (trainer?.mons.length) {
          trainers.push({
            name: trainerLabel(trainer.className, trainer.name),
            className: trainer.className,
            mons: trainer.mons.map((mon) => (Array.isArray(mon) ? mon : [mon.species, mon.level])),
            ...(trainer.relative ? { relative: true } : {}),
          });
        }
      } else if (/ITEM_BALL/.test(o.graphics_id ?? "") && itemScripts[o.script]) {
        items.push({ name: itemName(itemScripts[o.script]) });
      }
    }
    for (const bg of map.bg_events ?? []) {
      if (bg.type === "hidden_item" && bg.item) items.push({ name: itemName(bg.item), hidden: true });
    }
    maps.push({ place: (map.region_map_section ?? dir).replace(/^MAPSEC_/, ""), trainers, items });
  }
  return maps;
}

// ---------- Gen 4 ----------

/** Item names in a game's items.h ("ITEM_POTION" → "potion"), longest first, for suffix matching. */
function itemKeys(repo) {
  return [...new Set([...read(`${repo}/include/constants/items.h`).matchAll(/\b(ITEM_\w+)/g)].map((m) => m[1]))]
    .filter((c) => !/^ITEM_(NONE|COUNT|MAX|DUMMY|UNUSED)/.test(c))
    .map((c) => [key(c.slice(5)), c])
    .sort((a, b) => b[0].length - a[0].length);
}
/** The item a script or flag is named after: "std_itemball_r30_antidote" → ITEM_ANTIDOTE. */
const itemFromName = (keys, name) => {
  const k = key(name);
  return keys.find(([item]) => item.length >= 3 && k.endsWith(item))?.[1];
};

function platinum() {
  const dex = JSON.parse(readFileSync("src/data/dex/platinum.json", "utf8"));
  const trainers = new Map(decompTrainers("platinum", speciesList, dex).map((t) => [t.constant, t]));
  const keys = itemKeys("pokeplatinum");
  // "HIDDEN_ITEM_ENTRY(ITEM_STARDUST, 1, 2, FLAG_OBTAINED_HIDDEN_JUBILIFE_CITY_STARDUST)"
  const hidden = Object.fromEntries(
    [...read("pokeplatinum/include/data/field/hidden_items.h").matchAll(/HIDDEN_ITEM_ENTRY\((ITEM_\w+),[^,]+,[^,]+,\s*(\w+)\)/g)].map((m) => [m[2], m[1]]),
  );
  const maps = [];
  for (const dir of list("pokeplatinum/res/field/maps")) {
    const base = `pokeplatinum/res/field/maps/${dir}/`;
    if (!existsSync(ROOT + base + "events.json")) continue;
    const events = JSON.parse(read(base + "events.json"));
    const header = existsSync(ROOT + base + "header.json") ? JSON.parse(read(base + "header.json")) : {};
    const mapTrainers = [];
    const items = [];
    for (const o of events.object_events ?? []) {
      const trainer = o.trainer?.id && trainers.get(o.trainer.id);
      if (trainer?.mons.length) {
        mapTrainers.push({ name: trainerLabel(trainer.className, trainer.name), className: trainer.className, mons: trainer.mons.map((mon) => [mon.species, mon.level]) });
      } else if (o.graphics_id === "OBJ_EVENT_GFX_POKEBALL" && o.script?.startsWith("VisibleItems_")) {
        const item = itemFromName(keys, o.id ?? o.script);
        if (item) items.push({ name: itemName(item) });
      }
    }
    for (const bg of events.bg_events ?? []) {
      if (bg.hidden_item && hidden[bg.hidden_item]) items.push({ name: itemName(hidden[bg.hidden_item]), hidden: true });
    }
    // "LocationNames_Text_Route201" → "Route201"
    const place = (header.locationName ?? dir).replace(/^LocationNames_Text_/, "");
    maps.push({ place, trainers: mapTrainers, items });
  }
  return maps;
}

function heartGoldSoulSilver() {
  const dex = JSON.parse(readFileSync("src/data/dex/heartgold-soulsilver.json", "utf8"));
  const all = decompTrainers("heartgold-soulsilver", speciesList, dex);
  const keys = itemKeys("pokeheartgold");
  // "std_trainer(TRAINER_BUG_CATCHER_DON)" → the first trainer of that class with that name;
  // "TRAINER_TEAM_ROCKET_GRUNT_12" → the 12th.
  const findTrainer = (constant) => {
    const [, base, n] = constant.replace(/^TRAINER_/, "").match(/^(.*?)(?:_(\d+))?$/);
    const k = key(base);
    return all.filter((t) => t.mons.length && key(t.className.replace(/^TRAINERCLASS_/, "") + t.name) === k)[Number(n ?? 1) - 1];
  };
  // ".eventsBank = NARC_zone_event_030_R29_bin, .mapsec = MAPSEC_ROUTE_29"
  const sections = Object.fromEntries(
    [...read("pokeheartgold/src/data/map_headers.h").matchAll(/eventsBank = NARC_zone_event_(\w+)_bin,\s*\.mapsec = MAPSEC_(\w+)/g)].map((m) => [m[1], m[2]]),
  );
  const maps = [];
  for (const file of list("pokeheartgold/files/fielddata/eventdata/zone_event")) {
    if (!file.endsWith(".json")) continue;
    const events = JSON.parse(read(`pokeheartgold/files/fielddata/eventdata/zone_event/${file}`));
    const trainers = [];
    const items = [];
    for (const o of events.objects ?? []) {
      const id = String(o.scriptId).match(/std_trainer\((TRAINER_\w+)\)/)?.[1];
      const trainer = id && findTrainer(id);
      if (trainer) {
        trainers.push({ name: trainerLabel(trainer.className, trainer.name), className: trainer.className, mons: trainer.mons.map((mon) => [mon.species, mon.level]) });
      } else if (String(o.scriptId).startsWith("std_itemball_")) {
        const item = itemFromName(keys, o.scriptId);
        if (item) items.push({ name: itemName(item) });
      }
    }
    for (const bg of events.bgs ?? []) {
      if (!String(bg.scriptId).startsWith("std_hiddenitem_")) continue;
      const item = itemFromName(keys, bg.scriptId);
      if (item) items.push({ name: itemName(item), hidden: true });
    }
    maps.push({ place: sections[file.replace(/\.json$/, "")] ?? file, trainers, items });
  }
  return maps;
}

// ---------- Places without wild Pokémon ----------

// Story places with trainers or items but no wild Pokémon aren't areas of the encounter data, so
// they're shown with the area next to them on the way: [place name it starts with, the areas to
// show it with (the first that exists in the game), the name to show].
const ATTACH = [
  // Kanto
  ["PewterCity", ["Viridian Forest", "Route 2"], "Pewter City"],
  ["PewterGym", ["Viridian Forest", "Route 2"], "Pewter Gym"],
  ["SSAnne", ["Vermilion City"], "S.S. Anne"],
  ["RocketHideout", ["Celadon City"], "Rocket Hideout"],
  ["GameCorner", ["Celadon City"], "Game Corner"],
  ["SilphCo", ["Saffron City"], "Silph Co."],
  ["FightingDojo", ["Saffron City", "Route 5"], "Fighting Dojo"],
  ["SaffronCity", ["Saffron City", "Route 5"], "Saffron City"],
  ["KantoSafariZone", ["Safari Zone"], "Safari Zone"],
  ["KantoVictoryRoad", ["Victory Road"], "Victory Road"],
  ["RocketWarehouse", ["Five Isle Meadow"], "Rocket Warehouse"],
  ["TwoIsland", ["Cape Brink"], "Two Island"],
  ["ThreeIsland", ["Three Isle Port", "Bond Bridge"], "Three Island"],
  ["ThreeIslePath", ["Three Isle Port", "Bond Bridge"], "Three Isle Path"],
  ["SixIsland", ["Water Path"], "Six Island"],
  ["SilverCave", ["Mt. Silver"], "Mt. Silver"],
  // Johto
  ["RadioTower", ["Goldenrod City"], "Radio Tower"],
  ["Lighthouse", ["Olivine City"], "Glitter Lighthouse"],
  ["MahoganyTown", ["Team Rocket HQ", "Lake of Rage"], "Mahogany Town"],
  ["TinTower", ["Bell Tower"], "Tin Tower"],
  ["BellchimeTrail", ["Bell Tower", "Ecruteak City"], "Bellchime Trail"],
  ["CliffEdgeGate", ["Route 47"], "Cliff Edge Gate"],
  ["CliffCave", ["Route 47"], "Cliff Cave"],
  // Hoenn
  ["MauvilleCity", ["Route 110"], "Mauville City"],
  ["MtChimney", ["Jagged Pass"], "Mt. Chimney"],
  ["FallarborTown", ["Route 113"], "Fallarbor Town"],
  ["FortreeCity", ["Route 119"], "Fortree City"],
  ["AquaHideout", ["Team Aqua Hideout"], "Aqua Hideout"],
  ["ScorchedSlab", ["Route 120"], "Scorched Slab"],
  ["Underwater124", ["Route 124"], "Underwater"],
  ["Underwater125", ["Route 125"], "Underwater"],
  ["Underwater126", ["Route 126"], "Underwater"],
  ["Underwater127", ["Route 127"], "Underwater"],
  ["Underwater128", ["Route 128"], "Underwater"],
  // Sinnoh
  ["VerityLakefront", ["Lake Verity"], "Verity Lakefront"],
  ["JubilifeCity", ["Route 202"], "Jubilife City"],
  ["TeamGalacticEternaBuilding", ["Eterna City"], "Galactic Eterna Building"],
  ["SolaceonTown", ["Route 209"], "Solaceon Town"],
  ["GalacticHQ", ["Veilstone City"], "Galactic HQ"],
  ["GrandLake", ["Route 213"], "Hotel Grand Lake"],
  ["PokemonMansion", ["Route 212", "Pokémon Mansion"], "Pokémon Mansion"],
  ["SnowpointCity", ["Acuity Lakefront"], "Snowpoint City"],
  ["SurvivalArea", ["Route 225"], "Survival Area"],
].map(([place, areas, name]) => [key(place), areas.map(key), name]);

// ---------- Output ----------

const GAMES = {
  red: () => gen1("pokered"), blue: () => gen1("pokered"), yellow: () => gen1("pokeyellow"),
  gold: () => gen2("pokegold", "gold-silver"), silver: () => gen2("pokegold", "gold-silver"),
  crystal: () => gen2("pokecrystal", "crystal"),
  ruby: () => gen3("pokeruby", "ruby-sapphire", "data/item_ball_scripts.inc"),
  sapphire: () => gen3("pokeruby", "ruby-sapphire", "data/item_ball_scripts.inc"),
  emerald: () => gen3("pokeemerald", "emerald", "data/scripts/item_ball_scripts.inc"),
  firered: () => gen3("pokefirered", "firered-leafgreen", "data/scripts/item_ball_scripts.inc"),
  leafgreen: () => gen3("pokefirered", "firered-leafgreen", "data/scripts/item_ball_scripts.inc"),
  platinum, heartgold: heartGoldSoulSilver, soulsilver: heartGoldSoulSilver,
};

// ---------- ROM hacks ----------

const HACK_DOCS = "data-source/hacks/";
const readDoc = (file) => readFileSync(HACK_DOCS + file, "utf8").replace(/\r/g, "");
/** A species as the docs write it ("Nidoran♀", "Farfetch'd", "Mime Jr.") → the app's name. */
// A form ("Rotom-Wash", "Kyurem-Black") becomes its species, which is what sprites and the Pokédex know.
const docSpecies = (name) => {
  const n = name.trim().replace(/♀/g, " f").replace(/♂/g, " m");
  return lookup(n)?.name ?? lookup(n.split("-")[0])?.name ?? name.trim();
};
/** "Route 204 ~ South" → ["South", "Route 204"]: the part after "~" is a place inside the first. */
const docPlace = (header) => header.split("~").map((s) => s.trim()).reverse();

/**
 * Drops a doc's starter variants: a rival listed once per starter, with the same name on
 * consecutive lines and teams differing in one Pokémon.
 */
function withoutStarterVariants(trainers) {
  return trainers.filter((t, i) => {
    const same = trainers.filter((o, j) => Math.abs(j - i) <= 2 && o.name === t.name && o.mons.length === t.mons.length);
    if (same.length < 2) return true;
    const differing = (a, b) => a.mons.filter((m, k) => m[0] !== b.mons[k][0]).length;
    return !same.every((o) => o === t || differing(o, t) <= 1);
  });
}

/**
 * Renegade Platinum and Sacred Gold / Storm Silver: "Route 202\n---\nLass Natalie    Sentret
 * Lv. 7, Bidoof Lv. 7". Rematches (after "Rematches") and full rosters of important trainers
 * (one Pokémon per line) are skipped.
 */
function drayanoTrainers(file) {
  const lines = readDoc(file).split("\n");
  const start = lines.findIndex((l) => /^Area Changes/.test(l));
  const maps = [];
  let map = null;
  let rematches = false;
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    if (lines[i + 1]?.startsWith("---") && line.trim() && !line.startsWith("=")) {
      map = { place: docPlace(line), follow: true, trainers: [], items: [] };
      maps.push(map);
      rematches = false;
      continue;
    }
    if (/^Rematches/.test(line)) rematches = true;
    const m = map && !rematches && line.match(/^(\S.*?)\s{2,}(\S.*\bLv\. \d+)\s*$/);
    if (!m) continue;
    const parts = m[2].split(",").map((p) => p.trim().match(/^(.+?) Lv\. (\d+)$/));
    if (parts.some((p) => !p)) continue;
    // "Youngster Tristan (!)", "Ace Trainer Ben*", "Youngster Joey (M10a-8p)" → "Youngster Tristan"
    const name = m[1].replace(/\s*\(.*?\)|\*/g, "").trim();
    map.trainers.push({ name, mons: parts.map((p) => [docSpecies(p[1]), Number(p[2])]) });
  }
  for (const m of maps) m.trainers = withoutStarterVariants(m.trainers);
  return maps;
}

/**
 * Blaze Black 2 / Volt White 2 Redux: "Route 20\n+++", then "● Youngster Terrell:" with one
 * "Patrat [Analytic], lv.6: moves" line per Pokémon. Names in capitals are the important
 * battles (milestones already); starter-dependent teams are rivals.
 */
function reduxTrainers() {
  const lines = readDoc("bbvw2-trainers.txt").split("\n");
  const start = lines.findIndex((l) => /^Trainer Changes/.test(l));
  const end = lines.findIndex((l, i) => i > start && /^The Postgame/.test(l));
  const maps = [];
  let map = null;
  let trainer = null;
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    if (lines[i + 1]?.startsWith("+++")) {
      map = { place: docPlace(line.replace(/\(.*?\)/g, "")), follow: true, trainers: [], items: [], postGame: end > 0 && i > end };
      maps.push(map);
      trainer = null;
      continue;
    }
    const head = map && line.match(/^[●○]\S*\s+(.+?)(?:\s+-\s+.*)?:\s*$/);
    if (head) {
      // Challenge Mode's own teams are skipped: the app uses Normal Mode's (like the milestones).
      const name = head[1].replace(/\s*\(.*?\)/g, "").trim();
      trainer = name === name.toUpperCase() || /\[Challenge/i.test(line) ? null : { name: name.replace(/\s*\[.*?\]/g, ""), mons: [] };
      if (trainer) map.trainers.push(trainer);
      continue;
    }
    if (!trainer) continue;
    if (/^\(If you picked/.test(line)) {
      map.trainers.pop();
      trainer = null;
      continue;
    }
    if (line.startsWith("---") || !line.trim()) {
      trainer = null;
      continue;
    }
    const mon = line.match(/^(.+?) \[.*?\], lv\.(\d+)/);
    if (mon) trainer.mons.push([docSpecies(mon[1]), Number(mon[2])]);
  }
  for (const m of maps) m.trainers = m.trainers.filter((t) => t.mons.length);
  return maps;
}

/**
 * Blaze Black / Volt White: "Route 2\n---", then one trainer per line, "Youngster Jimmy: Hoothoot
 * L7, Wurmple L7". Lines starting "*" are the important battles (milestones already). A "D"
 * after the name is a double battle.
 */
function bbvwTrainers() {
  const lines = readDoc("bbvw-trainers.txt").split(/\r?\n/);
  const maps = [];
  let map = null;
  lines.forEach((line, i) => {
    if (lines[i + 1]?.trim() === "---") {
      map = { place: docPlace(line.trim()), follow: true, trainers: [], items: [] };
      maps.push(map);
      return;
    }
    const m = map && line.match(/^([^*:]+): (.+)$/);
    if (!m || !/ L\d+/.test(m[2])) return;
    const double = / D$/.test(m[1]);
    const mons = [...m[2].matchAll(/([^,]+?) L(\d+)/g)].map(([, species, level]) => [docSpecies(species), Number(level)]);
    map.trainers.push({ name: m[1].replace(/ D$/, "").replace(/^PKMN /, "Pokémon ").trim(), mons, ...(double ? { note: "Double battle" } : {}) });
  });
  return maps.filter((m) => m.trainers.length);
}

/** "Poké Ball x50", "Lagging Tail (Hidden)" → { name, hidden } */
function docItem(text) {
  const hidden = /\(Hidden\)/i.test(text);
  const name = text.replace(/\(.*?\)/g, "").replace(/\s+x\d+\s*$/i, "").trim().replace(/^X-/, "X ").replace(/^Exp Share$/, "Exp. Share");
  return { name, ...(hidden ? { hidden: true } : {}) };
}

/** Redux: "~~~~~ Route 20 ~~~~~" then one item per line, "Old -> New" when it was changed. */
function reduxItems() {
  const lines = readDoc("bbvw2-items.txt").split("\n");
  const start = lines.findIndex((l) => /^Item Locations/.test(l));
  const maps = [];
  let map = null;
  for (let i = start + 2; i < lines.length && !lines[i].startsWith("====="); i++) {
    const head = lines[i].match(/^~+\s*(.+?)\s*~+$/);
    if (head) {
      map = { place: docPlace(head[1].replace(/\(.*?\)/g, "")), follow: true, trainers: [], items: [] };
      maps.push(map);
    } else if (map && lines[i].trim() && !lines[i].startsWith("*")) {
      // A trailing "*" means Easy/Normal Mode only (kept), "**" Challenge Mode only (skipped).
      const text = lines[i].split("->").pop().trim();
      if (text.endsWith("**")) continue;
      const item = docItem(text.replace(/\*+$/, ""));
      if (item.name) map.items.push(item);
    }
  }
  return maps;
}

/** A doc's place, without notes: "Route 212 (South)" → "Route 212" */
const cleanPlace = (text) => text.replace(/\(.*?\)/g, "").trim();
/** Where an item can't be picked up on the way: shops, prizes, trades, Pokémon holding it. */
const NOT_ON_THE_WAY = /Buyable|Purchas|Trade|attached|Prize|Dept\.? Store|Mart\b|Game Corner/i;

/**
 * Renegade Platinum: Platinum's own items, except the TMs and the held and evolution items,
 * whose places the doc lists ("Item Locations" and "TM Locations" tables).
 */
function renegadeItems() {
  const lines = readDoc("renegade-platinum-items.txt").split("\n");
  const section = (title) => {
    const from = lines.findIndex((l) => l.trim() === title);
    const to = lines.findIndex((l, i) => i > from + 1 && l.startsWith("====="));
    return lines.slice(from + 2, to < 0 ? undefined : to);
  };
  const documented = new Set();
  const maps = [];
  const add = (placeText, item) => {
    if (NOT_ON_THE_WAY.test(placeText)) return;
    maps.push({ place: [cleanPlace(placeText)], trainers: [], items: [item] });
  };
  for (const line of section("Item Locations")) {
    const m = line.match(/^(\S.*?)\s{2,}(\S.*)$/);
    if (!m || m[1] === "Item" || m[1].startsWith("---")) continue;
    documented.add(key(m[1]));
    for (const place of m[2].split(/,\s*/)) {
      const hidden = /\(Hidden\)/i.test(place);
      const gift = /\b(Gift|from NPC|NPC)\b/i.test(place);
      add(place, { name: m[1], ...(hidden ? { hidden: true } : {}), ...(gift ? { note: "Gift" } : {}) });
    }
  }
  for (const line of section("TM Locations")) {
    const m = line.match(/^(TM\d+ .+?)\s{2,}(.+?)\s{2,}(.+?)(?:\s+\*)?\s*$/);
    if (!m) continue;
    add(m[2], { name: m[1], ...(/^Gift/.test(m[3]) ? { note: m[3].trim() } : {}) });
  }
  const base = platinum().map((map) => ({
    ...map,
    trainers: [],
    items: map.items.filter((item) => !/^(TM|HM)\d/.test(item.name) && !documented.has(key(item.name))),
  }));
  return [...base, ...maps];
}

/**
 * Sacred Gold / Storm Silver: HeartGold/SoulSilver's items, changed as the doc describes in
 * words ("TM19 Giga Drain: Also found in an item ball on Route 39.", "Removed from Route 26").
 */
function sacredGoldItems(areas) {
  const text = readDoc("sgss-items.txt");
  const base = heartGoldSoulSilver().map((map) => ({ ...map, trainers: [] }));
  // The doc names every TM ("TM19 Giga Drain"); use that instead of the bare number.
  const tmNames = Object.fromEntries([...text.matchAll(/^(TM\d+) ([^:]+):/gm)].map((m) => [m[1], `${m[1]} ${m[2].trim()}`]));
  for (const map of base) for (const item of map.items) item.name = tmNames[item.name] ?? item.name;
  // Places the doc can mention, longest first, so "Route 39" isn't read as "Route 3".
  const places = [...new Set([...areas.map((a) => a.name), ...ATTACH.map((a) => a[2]), "Olivine Lighthouse", "Rocket Hideout", "Team Rocket's Hideout"])]
    .filter((p) => p !== "Starter")
    .sort((a, b) => b.length - a.length);
  const mentioned = (clause) => {
    const found = [];
    let rest = clause;
    for (const place of places) {
      const re = new RegExp(`\\b${place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (re.test(rest)) {
        found.push(place);
        rest = rest.replace(re, " ");
      }
    }
    return found;
  };
  const added = [];
  for (const m of text.matchAll(/^((?:TM\d+ )?[A-Z][\w' .-]+?): (.+)$/gm)) {
    const name = tmNames[m[1].split(" ")[0]] ?? m[1].trim();
    for (const clause of m[2].split(/[;.]\s*/)) {
      const at = mentioned(clause);
      if (!at.length) continue;
      if (/removed/i.test(clause)) {
        for (const map of base) {
          if (at.some((p) => key(map.place).startsWith(key(p).slice(0, 6)) || key(p).includes(key(map.place)))) {
            map.items = map.items.filter((item) => item.name !== name);
          }
        }
      } else if (!/buy|purchas|Mart|shop|Coins|lottery/i.test(clause)) {
        const gift = /received|given|gift|from a |from an |from the |exchange|automatically|Obtained from|reward/i.test(clause);
        const hidden = /hidden/i.test(clause);
        for (const place of at) {
          added.push({ place: [place], trainers: [], items: [{ name, ...(hidden ? { hidden: true } : {}), ...(gift ? { note: "Gift" } : {}) }] });
        }
      }
    }
  }
  return [...base, ...added];
}

/**
 * Inclement Emerald's docs (a shared Google Drive folder, see INCLEMENT_DOCS): a spreadsheet of
 * the important trainers, and a PDF of the earliest place to get each useful item. Regular
 * trainers aren't documented, so only the "Others" sheet's optional battles are listed (the
 * other sheets are the roadmap's milestones). Without the files, Inclement gets nothing.
 */
const INCLEMENT_DOCS = HACK_DOCS + "inclement/";

/** Doc places that aren't roadmap areas → [the place to show, the area it's in] */
const INCLEMENT_PLACES = [
  [/^Trick [Hh]ouse/, null, "Route 110"],
  [/^House above Mauville/, "Winstrates' house", "Route 111"],
  [/^Mauville/, "Mauville City", "Route 110"],
  [/^Verdant Glade/, null, "Verdanturf Glade"],
  [/^(Team )?Magma Hideout|^MAGMA_HIDEOUT/, "Team Magma Hideout", "Team Magma Hideout"],
  [/^Safari Zone|^SAFARI_ZONE/, "Safari Zone", "Route 121"],
  [/^Fallarbor/, "Fallarbor Town", "Route 113"],
  [/^Pokémon Fan Club/, "Pokémon Fan Club", "Slateport City"],
  [/^(Petalburg|Dewford|Mossdeep) Gym/, null, null],
];
/** "Trick House 4" → ["Trick House 4", "Route 110"]; "Petalburg Woods 2" → ["Petalburg Woods"] */
function inclementPlace(text) {
  const place = text.replace(/\(.*?\)/g, "").split(":")[0].replace(/\s+/g, " ").trim();
  const rule = INCLEMENT_PLACES.find(([re]) => re.test(place));
  if (rule?.[2]) return [rule[1] ?? place, rule[2]];
  // "Petalburg Woods 2": the doc numbers some places' parts
  return [/^Route /.test(place) ? place : place.replace(/ \d+$/, "")];
}

/** "Max Level -1" → -1 */
const capOffset = (text) => Number(text.match(/Max Level\s*([+-]\s*\d+)?/i)?.[1]?.replace(/\s/g, "") ?? 0);
/** "Mega Venusaur", "Landorus-Therian" → the species */
const inclementSpecies = (name) => docSpecies(name.replace(/^(Mega|Primal|Alolan|Galarian) /, "").replace(/_/g, " "));

function inclementTrainers() {
  if (!existsSync(INCLEMENT_DOCS + "trainers.xlsx")) return [];
  const rows = readXlsx(INCLEMENT_DOCS + "trainers.xlsx").get("Others") ?? [];
  const maps = [];
  let group = null; // { title, place, note, trainers }
  let columns = []; // [column, trainer] for the trainers side by side in the current block
  rows.forEach((row, n) => {
    const label = row?.[1];
    if (label === "Trainer") {
      const named = row.map((text, col) => [col, text]).filter(([col, text]) => col > 1 && text);
      // "Winstrate Family" heads a group whose battles come next ("#1: Victor", "#2: Victoria")
      if (named.length === 1 && !/^#\d/.test(named[0][1]) && rows[n + 1]?.[1] === "Info" && rows[n + 3]?.[1] === "Trainer") {
        group = { title: named[0][1].replace(/ Family$/, ""), trainers: [] };
        columns = [];
        return;
      }
      const isMember = group?.title && /^#\d/.test(named[0][1]);
      if (!isMember) group = { title: null, trainers: [] };
      columns = named.map(([col, text]) => {
        const postGame = /\(Post-game\)/i.test(text);
        const name = text.replace(/^#\d+:\s*/, "").replace(/\s*\(.*?\)/g, "").trim();
        const trainer = { name: group.title ? `${group.title} ${name}` : name, mons: [], relative: true, notes: postGame ? ["Post-game"] : [] };
        if (/\(Must beat (.*?)\)/i.test(text)) trainer.notes.push(`After ${text.match(/\(Must beat (.*?)\)/i)[1]}`);
        group.trainers.push(trainer);
        return [col, trainer];
      });
      maps.push(group);
    } else if (label === "Info") {
      for (const text of row.filter(Boolean)) {
        const location = text.match(/^Location:\s*(.+)/);
        if (location) group.place = inclementPlace(location[1]);
        const reward = text.match(/^Reward:\s*(.+)/);
        if (reward && !/^-+$|Bragging/i.test(reward[1].trim())) group.reward = `Reward: ${reward[1].trim()}`;
      }
    } else if (label === "Pokemon" || label === "Level") {
      const owner = (col) => [...columns].reverse().find(([from]) => col >= from)?.[1];
      row.forEach((text, col) => {
        const trainer = col > 1 && text && owner(col);
        if (!trainer) return;
        if (label === "Pokemon") trainer.mons.push([inclementSpecies(text), 0, col]);
        else {
          const mon = trainer.mons.find((m) => m[2] === col);
          if (mon) mon[1] = capOffset(text);
        }
      });
    }
  });
  return [...new Set(maps)].map((g) => ({
    place: g.place ?? [g.title],
    trainers: g.trainers.map((t, i) => {
      const notes = [...t.notes, ...(g.reward && i === g.trainers.length - 1 ? [g.reward] : [])];
      return { name: t.name, mons: t.mons.map(([species, level]) => [species, level]), relative: true, ...(notes.length ? { note: notes.join(" · ") } : {}) };
    }),
    items: [],
  }));
}

/**
 * Inclement Emerald's regular trainers: who stands on each map comes from the hack's own map
 * files (BuffelSaft/pokeemerald's data/maps, downloaded to data-source/hacks/inclement/repo/),
 * and their teams from the hack's trainer data (trainers.json, made by the Inclement calc from
 * trainer_parties.h; levels are relative to the level cap). Trainers come in each map's order.
 */
function inclementMapTrainers() {
  const file = "data-source/hacks/inclement/source-data/trainers.json";
  const repo = "../hacks/inclement/repo";
  if (!existsSync(file) || !existsSync(`${ROOT}${repo}/data/maps`)) return [];
  const dex = JSON.parse(readFileSync("src/data/dex/inclement-emerald.json", "utf8"));
  const byKey = new Map(Object.keys(dex.species).map((name) => [key(name), name]));
  // "SPECIES_MR_MIME" → "Mr. Mime"; forms ("SPECIES_ZIGZAGOON_GALARIAN") → the species
  const speciesOf = (constant) => {
    const words = constant.replace(/^SPECIES_/, "").split("_");
    for (let n = words.length; n > 0; n--) {
      const name = byKey.get(key(words.slice(0, n).join("")));
      if (name) return name;
    }
    return titleCase(constant.replace(/^SPECIES_/, ""));
  };
  const parties = new Map(
    Object.entries(JSON.parse(readFileSync(file, "utf8"))).map(([id, t]) => [
      id,
      {
        // "Aqua Admin" → TRAINER_CLASS_AQUA_ADMIN, as the game's own data names classes
        className: "TRAINER_CLASS_" + (t.class ?? "").replace(/é/g, "e").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, ""),
        name: t.name ?? "",
        mons: (t.party ?? []).map((mon) => [speciesOf(mon.species), mon.levelOffset ?? 0]),
        relative: true,
      },
    ]),
  );
  // Map sections Inclement's roadmap names differently
  const RENAMED = { VERDANTURF_MEADOW: "Verdanturf Glade" };
  return gen3(repo, "emerald", "data/scripts/item_ball_scripts.inc", parties).map((map) => {
    const place = RENAMED[map.place] ?? map.place;
    return {
      ...map,
      // The items are the docs' (inclementItems): only the trainers come from here
      items: [],
      place: INCLEMENT_PLACES.some(([re, , area]) => area && re.test(place)) ? inclementPlace(place) : place,
    };
  });
}

/**
 * Elite Redux's regular trainers, from its game data (see elite-redux-data.mjs): each trainer's
 * map and Normal team, in the data's order (the story's). Levels follow the level cap, so
 * they're shown relative to it (all at the cap). Bosses and rivals are milestones already.
 */
function eliteReduxTrainers() {
  if (!hasEliteRedux()) return null;
  const er = eliteRedux();
  const BOSS = /^(Leader|Elite Four|Champion|Aqua Leader|Magma Leader|Aqua Admin|Magma Admin|Pkmn Trainer \d|Monotype Champion|Johto Champ|Buffel)$/;
  const maps = [];
  for (const t of er.trainers) {
    const trainerClass = er.tclassT[t.tclass] ?? "";
    const place = erMapName(t.map)?.replace(/^Magma Hideout/, "Team Magma Hideout");
    if (BOSS.test(trainerClass) || !place || /^(Tree Stage|Battle|Trainer Hill|SSTidal)/.test(place) || !t.party?.length) continue;
    // "Grunt Petalburg Woods" → "Team Aqua Grunt"; "Rick" → "Bug Catcher Rick"
    const name = t.name.startsWith("Grunt") ? `${trainerClass} Grunt` : `${trainerClass.replace(/ [MF]$|\s*\d+$/, "").replace(/^Pkmn /, "Pokémon ")} ${t.name.replace(/ 1$/, "")}`;
    const mons = t.party.map((p) => [erSpecies(p.spc).species, 0]);
    maps.push({ place, trainers: [{ className: "TRAINER_CLASS_" + trainerClass.toUpperCase().replace(/\W+/g, "_"), name, mons, relative: true, ...(t.db && { note: "Double battle" }) }], items: [] });
  }
  return maps;
}

/** "Charizardite_X" → "Charizardite X", "Up - Grade" → "Up-Grade" */
const inclementItemName = (text) => text.replace(/_/g, " ").replace(/\s*-\s*/g, "-").replace(/\s+/g, " ").replace(/\s*\(x\d+\)$/i, "").trim();
/** Got some other way than picking it up on the way: shops, trades, wild Pokémon */
const INCLEMENT_ELSEWHERE = /^(Buy|Wild)|Held by|Mart\b|Market|Dep(artmen)?t\.? Store|^Wild\b|^Any\b/i;

function inclementItems() {
  const base = GAMES.emerald().map((map) => ({
    ...map,
    // Emerald's places that Inclement's roadmap names differently
    place: INCLEMENT_PLACES.some(([re, , area]) => area && re.test([map.place].flat()[0])) ? inclementPlace([map.place].flat()[0]) : map.place,
    trainers: [],
    // Inclement turned the hidden Heart Scales into Bottle Caps
    items: map.items.map((item) => (item.name === "Heart Scale" && item.hidden ? { ...item, name: "Bottle Cap" } : item)),
  }));
  if (!existsSync(INCLEMENT_DOCS + "items.pdf")) return base;
  const lines = toLines(readPdfText(INCLEMENT_DOCS + "items.pdf"));
  const textOf = (runs) => runs.map((r) => r.text).join("").replace(/\s+/g, " ").trim();
  const documented = new Set();
  const added = [];
  let columns = null; // where the Location and Method columns start
  let bottleCaps = false;
  for (const line of lines) {
    const text = textOf(line.runs);
    if (!text) continue;
    const x = Math.round(line.runs.find((r) => r.text.trim())?.x ?? 0);
    const heading = line.runs.map((r) => r.text.trim()).filter(Boolean);
    if (heading[0] === "Item" && heading.includes("Location")) {
      const at = (word) => line.runs.find((r) => r.text.trim() === word)?.x;
      columns = [at("Location") - 2, (at("Method") ?? 1e4) - 2];
      continue;
    }
    if (x <= 73) {
      // A section heading or paragraph ends the table
      columns = null;
      if (/^One-? ?time locations/i.test(text)) bottleCaps = true;
      else if (/^Repeatable/i.test(text)) bottleCaps = false;
      continue;
    }
    if (bottleCaps) {
      // "• Route 110: Hidden in a clear patch in the grass"
      const m = text.match(/^•\s*(.+?):\s*(.+)$/);
      if (!m || /^All hidden items/i.test(m[1]) || /Trade|Buy/i.test(m[2])) continue;
      const hidden = /hidden/i.test(m[2]);
      added.push({ place: inclementPlace(m[1]), trainers: [], items: [{ name: "Bottle Cap", ...(hidden ? { hidden: true } : {}), note: m[2].replace(/^Hidden\s*/i, "").replace(/^\w/, (c) => c.toUpperCase()) }] });
      continue;
    }
    if (!columns) continue;
    const cell = (from, to) => textOf(line.runs.filter((r) => r.x >= from && r.x < to));
    const [itemText, where, method] = [cell(0, columns[0]), cell(columns[0], columns[1]), cell(columns[1], 1e4)];
    if (!itemText || !where || /^All$/.test(itemText)) continue;
    const name = inclementItemName(itemText);
    documented.add(key(name));
    const respawns = columns[1] >= 1e4 - 2; // the "Respawning Items" table has no Method column
    for (const part of where.split(/,\s*(?![^()]*\))/)) {
      if (INCLEMENT_ELSEWHERE.test(part) || INCLEMENT_ELSEWHERE.test(method)) continue;
      const hidden = respawns || /\(hidden\)/i.test(part) || /^Hidden item$/i.test(method);
      const needs = part.match(/\(req:\s*([^)]*)\)?/i)?.[1]?.trim();
      const notes = [
        ...(method && !/^(Find\b|Hidden item$)/i.test(method) ? [method.replace(/^Defeat /, "Beat ")] : []),
        ...(needs ? [`Needs ${needs}`] : []),
        ...(respawns ? ["Respawns daily"] : []),
      ];
      added.push({ place: inclementPlace(part), trainers: [], items: [{ name, ...(hidden ? { hidden: true } : {}), ...(notes.length ? { note: notes.join(" · ") } : {}) }] });
    }
  }
  // The doc gives every TM and the items it lists a place of their own: drop Emerald's.
  for (const map of base) map.items = map.items.filter((item) => !/^(TM|HM)\d/.test(item.name) && !documented.has(key(item.name)));
  return [...base, ...added];
}

// ---------- Run & Bun ----------
// Every trainer's team from dekzeh's calc (data-source/hacks/run-and-bun/gen8.js, see
// run-and-bun-sets.mjs). The hack keeps Emerald's maps and most of its trainers, so each one is
// placed where Emerald's trainer of that name stands; the ones the calc names after their place
// ("Team Magma Grunt Magma Hideout #4") by that place. Bosses are milestones already.

/** A place named in the calc's trainer name → the place (or [sub-place, area]) */
const RUN_AND_BUN_PLACES = [
  [/Magma Hideout/i, "Team Magma Hideout"],
  [/Aqua Hideout/i, "Team Aqua Hideout"],
  [/Mt\.? ?Pyre/i, "Mt. Pyre"],
  [/Mt\.? ?Chimney/i, "Mt. Chimney"],
  [/Space ?Cent(er|re)?/i, ["Space Center", "Mossdeep City"]],
  [/Weather ?Inst(itute)?/i, ["Weather Institute", "Route 119"]],
  [/Seafloor ?Cavern/i, "Seafloor Cavern"],
  [/Petalburg Woods/i, "Petalburg Woods"],
  [/Museum/i, ["Oceanic Museum", "Slateport City"]],
  [/^Winstrate /, ["Winstrates' House", "Route 111"]],
];

function runAndBunTrainers() {
  const parties = runAndBunParties(speciesList);
  if (!parties) return null;
  const bosses = new Set(Object.values(RUN_AND_BUN_TRAINERS).flatMap((n) => (Array.isArray(n) ? n : Object.values(n))));
  // Emerald's trainers: where each stands, in the order of its area details
  const emerald = JSON.parse(readFileSync(`${OUT}emerald.json`, "utf8"));
  const emeraldAreas = JSON.parse(readFileSync("src/data/encounters/emerald.json", "utf8")).areas;
  const areaName = new Map(emeraldAreas.map((a) => [a.id, a.name]));
  const areaOrder = new Map(emeraldAreas.map((a, i) => [a.id, i]));
  const person = (name) => key(name.replace(/\s+and\s+/gi, " & ").split("&")[0].trim().split(" ").pop());
  const byName = new Map();
  const byPerson = new Map();
  let order = 0;
  for (const [areaId, { trainers }] of Object.entries(emerald)) {
    for (const t of trainers) {
      const spot = { name: t.name, area: areaName.get(areaId), place: t.place, rank: areaOrder.get(areaId) * 1000 + order++ };
      byName.set(key(t.name.replace(/\s+and\s+/gi, " & ")), spot);
      byPerson.set(person(t.name), byPerson.has(person(t.name)) ? null : spot); // null: more than one
    }
  }
  const seen = new Set();
  const placed = [];
  const unmatched = [];
  for (const [calcName, team] of parties) {
    const name = calcName.trim().replace(/[♀♂]/g, "");
    // (Steven at the Space Center is your partner, not a trainer to beat)
    if (bosses.has(calcName) || seen.has(name) || /^Trainer Steven/.test(name)) continue;
    seen.add(name);
    const mons = team.map((m) => [m.species, m.level]);
    const same = byName.get(key(name.replace(/\s+and\s+/gi, " & ")));
    const spot = same ?? byPerson.get(person(name));
    if (spot) {
      // The same trainer as Emerald's: Emerald's spelling ("Twins Amy & Liv", not "Twins Amy And Liv")
      const shown = same ? same.name : name;
      placed.push({ rank: spot.rank, map: { place: spot.place ? [spot.place, spot.area] : spot.area, trainers: [{ name: shown, mons }], items: [] } });
      continue;
    }
    const where = RUN_AND_BUN_PLACES.find(([re]) => re.test(name));
    if (where) {
      // "Team Magma Grunt Magma Hideout #4" → "Team Magma Grunt"
      const shown = where[0].source.startsWith("^") ? name : name.replace(where[0], "").replace(/\s*#\s*\w+/g, "").replace(/\s*&\s*Grunt.*$/, "s").replace(/\s+/g, " ").trim();
      placed.push({ rank: Infinity, map: { place: where[1], trainers: [{ name: shown, mons }], items: [] } });
    } else unmatched.push(name);
  }
  if (unmatched.length) console.log(`  run-and-bun: no place for ${unmatched.length} trainers (${unmatched.join(", ")})`);
  return placed.sort((a, b) => a.rank - b.rank).map((p) => p.map);
}

// ---------- Radical Red ----------
// Its documented trainers (mini bosses, optional bosses, Team Rocket and post-game fights) from
// radicalredtracker.com's data, saved as data-source/hacks/radical-red/bosses.js: species and
// levels only. A level given as "Highest Lv −3" scales with the highest level in your party.
// The tracker lists no other trainers, so the routes' regular ones aren't here.

const RADICAL_RED = "data-source/hacks/radical-red/bosses.js";
/** The tracker's place (the first part of a title, shortened) → the place, or [sub-place, area] */
const RADICAL_RED_PLACES = {
  "VIRID. FOREST": "Viridian Forest", "NUGG. BRIDGE": ["Nugget Bridge", "Route 24"], "DIG HOUSE": ["Dig House", "Cerulean City"],
  "GAME CORNER": ["Game Corner", "Celadon City"], "ROCKET HIDE.": ["Rocket Hideout", "Celadon City"], "SILPH CO.": ["Silph Co.", "Saffron City"],
  "PKMN TOWER": "Pokémon Tower", "CINNABAR GYM": ["Cinnabar Gym", "Cinnabar Island"], "INDIGO PLAT.": ["Indigo Plateau", "Victory Road"],
  "CELADON HOTEL": ["Celadon Hotel", "Celadon City"], "CERULEA. CAVE": "Cerulean Cave", "MANSION F4": "Pokémon Mansion",
  "OAK'S LAB": ["Oak's Lab", "Pallet Town"], "SEAFOAM ISL.": "Seafoam Islands", "ONE ISLAND": ["One Island", "Kindle Road"],
  "TREASURE BEA.": "Treasure Beach", "TWO ISLAND": ["Two Island", "Cape Brink"], JOYFUL: ["Joyful Game Corner", "Cape Brink"],
};
const rrCase = (text) => text.toLowerCase().replace(/(^|[\s(.&'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\bPkmn\b/g, "Pokémon");

function radicalRedTrainers() {
  if (!existsSync(RADICAL_RED)) return null;
  const text = readFileSync(RADICAL_RED, "utf8");
  // The site's script: a JSON document in a template string, read as text and parsed, never run
  const start = text.indexOf("JSON.parse(`") + "JSON.parse(`".length;
  const data = JSON.parse(text.slice(start, text.indexOf("`)", start)).replace(/\\\\/g, "\\"));
  const bases = [...speciesList].sort((a, b) => b.length - a.length);
  const species = (raw) => {
    const name = bases.find((b) => key(raw) === key(b) || key(raw).startsWith(key(b)) && raw.startsWith(b.split(/[ -]/)[0] + "-"));
    if (!name) throw new Error(`${RADICAL_RED}: unknown Pokémon "${raw}"`);
    return name;
  };
  const maps = [];
  for (const category of data.categories) {
    if (!/Mini|Optional|Rocket|Postgame/.test(category.name)) continue;
    for (const boss of category.bosses) {
      const parts = boss.title.split(" · ").map((p) => p.trim()).filter(Boolean);
      if (["PARTNER", "GYM LEADER", "ELITE FOUR"].includes(parts[0])) continue;
      const joyful = parts[0] === "JOYFUL";
      const where = RADICAL_RED_PLACES[parts[0]] ?? rrCase(parts[0]);
      // "LASS · ANN · & · GENTLEMAN · BROOKS" → "Lass Ann & Gentleman Brooks"; gauntlet steps go in the note
      const who = parts.slice(joyful ? 2 : 1).filter((p) => !/^(GAUNTLET|FINAL BATTLE|SECRET ROOM)/.test(p));
      const steps = parts.slice(1).filter((p) => /^(GAUNTLET|FINAL BATTLE|SECRET ROOM)/.test(p));
      const levels = boss.pokemon.map((p) => p.level.match(/^Highest Lv\s*([+-]?\s*\d+)?$/));
      const scales = levels.every(Boolean);
      const mons = boss.pokemon.map((p, i) => [species(p.species), scales ? Number((levels[i][1] ?? "0").replace(/\s/g, "")) : Number(p.level)]);
      if (!scales && levels.some(Boolean)) console.log(`  radical-red: ${boss.title} mixes fixed and scaling levels; skipped`);
      if (!scales && mons.some(([, level]) => !Number.isFinite(level))) continue;
      const note = [category.name === "Postgame" && "Post-game", category.name === "Optional Bosses" && "Optional", ...steps.map(titleCase), boss.subtitle && rrCase(boss.subtitle)]
        .filter(Boolean)
        .join(" · ");
      maps.push({
        place: where,
        trainers: [{ name: rrCase(who.join(" ")), mons, ...(scales && { relative: "party" }), ...(note && { note }), ...(category.name === "Postgame" && { keep: true }) }],
        items: [],
      });
    }
  }
  return maps;
}

// ---------- Emerald Seaglass ----------
// Its regular trainers (species and levels) from Mr. Walkthroughs' walkthrough, saved in
// data-source/hacks/seaglass-walkthrough (see seaglass-walkthrough.mjs): each one goes to the
// place its section heading names. Only the trainers the walkthrough covers; no items.

/** Headings that don't start with the place their trainers stand in */
const SEAGLASS_SECTIONS = [
  [/^Back Through Oldale/, "Route 102"],
  [/^Exiting the Woods/, "Route 104"],
  [/^Route 106 to Granite/, "Route 106"],
  [/^Slateport Beach/, "Route 109"],
  [/^Slateport to Route 110/, "Route 110"],
  [/^Backtracking to Oldale/, "Route 103"],
  [/^Rustboro City to Route 104/, "Rustboro City"],
  [/^Mauville City Gym/, "Mauville Gym"],
  [/^Mt\. Chimney/, "Mt. Chimney"],
  [/^Jagged Path/, "Jagged Pass"],
  [/^Completing Route 110/, "Route 110"],
  [/^Fortree City Gym/, "Fortree City"], // ("Fortree…" alone would go to Route 119, as in Emerald)
  [/^Team Magma Hideout/, "Magma Hideout"],
  [/^Team Aqua Hideout/, ["Team Aqua Hideout", "Lilycove City"]],
];
/** Subheadings that are a step of the walkthrough, not a place */
const NOT_A_PLACE = /Puzzle|Battl|Defeat|Challeng|Leader|Rival|Continuing|Deepest|Reaching|Rematch/i;

function seaglassTrainers() {
  const teams = readWalkthroughTeams();
  if (!teams) return null; // the pages aren't there: keep the file as it is
  const SPELLING = { ninetails: "Ninetales", combuskin: "Combusken", subbull: "Snubbull", tetacool: "Tentacool", roselina: "Roselia", exeguttor: "Exeggutor" };
  const resolve = makeSpeciesResolver(speciesList);
  const species = (raw) => {
    try {
      return resolve(SPELLING[key(raw)] ?? raw);
    } catch {
      console.warn(`  emerald-seaglass: unknown Pokémon "${raw}" in the walkthrough`);
      return null;
    }
  };
  return teams.map((t) => {
    const section = t.section.replace(/\s*\(.*?\)/g, "");
    const place = SEAGLASS_SECTIONS.find(([re]) => re.test(section))?.[1] ?? section;
    const sub = t.subsection && !NOT_A_PLACE.test(t.subsection) ? t.subsection.replace(/^The /, "") : null;
    const mons = t.team.map((m) => [species(m.species[0]), m.level]).filter(([name]) => name);
    return { place: sub ? [sub, place].flat() : place, follow: true, trainers: [{ name: t.trainer, mons }], items: [] };
  });
}

const HACKS = {
  "inclement-emerald": () => [...inclementMapTrainers(), ...inclementTrainers(), ...inclementItems()],
  "emerald-seaglass": () => seaglassTrainers(),
  "run-and-bun": () => runAndBunTrainers(),
  "radical-red": () => radicalRedTrainers(),
  "renegade-platinum": () => [...drayanoTrainers("renegade-platinum-trainers.txt"), ...renegadeItems()],
  "sacred-gold": (areas) => [...drayanoTrainers("sgss-trainers.txt"), ...sacredGoldItems(areas)],
  "storm-silver": (areas) => [...drayanoTrainers("sgss-trainers.txt"), ...sacredGoldItems(areas)],
  "elite-redux": () => eliteReduxTrainers(),
  "blaze-black": () => bbvwTrainers(),
  "volt-white": () => bbvwTrainers(),
  "blaze-black-2-redux": () => [...reduxTrainers(), ...reduxItems()],
  "volt-white-2-redux": () => [...reduxTrainers(), ...reduxItems()],
};

// ---------- Writing ----------

/** Sub-places that only say which part of an area: not worth a heading of their own. */
const PART_OF_AREA = /^(North|South|East|West|Northeast|Northwest|Southeast|Southwest|Inside|Outside|Entrance|Exit|Upper|Lower|Top|Bottom|Interior|Exterior|B?\d+F|Room \d+|Part \d+)\b/i;

// ---------- TM and HM names ----------
// Some decompilations name machines by number only ("TM12"), others by move only ("TM Taunt").
// Shown as the game does in the bag: "TM12 Taunt".

/** Move names in English, by PokéAPI identifier ("solar-beam" → "Solar Beam") and by key */
const MOVE_NAMES = (() => {
  const english = new Map();
  for (const line of readFileSync("data-source/pokeapi/move_names.csv", "utf8").split("\n").slice(1)) {
    const [id, language, name] = line.split(",");
    if (language === "9") english.set(id, name.trim());
  }
  const byKey = new Map();
  for (const line of readFileSync("data-source/pokeapi/moves.csv", "utf8").split("\n").slice(1)) {
    const [id, identifier] = line.split(",");
    const name = english.get(id);
    if (name) byKey.set(key(identifier), name);
  }
  return byKey;
})();
const moveName = (text) => MOVE_NAMES.get(key(text)) ?? text;

/** PokéAPI's machines: version group → { "TM04": "Calm Mind", "HM01": "Cut" } (HMs are numbered from 101) */
const POKEAPI_MACHINES = (() => {
  const english = new Map();
  for (const line of readFileSync("data-source/pokeapi/move_names.csv", "utf8").split("\n").slice(1)) {
    const [id, language, name] = line.split(",");
    if (language === "9") english.set(id, name.trim());
  }
  const groups = new Map(
    readFileSync("data-source/pokeapi/version_groups.csv", "utf8").split("\n").slice(1).map((line) => line.split(",").slice(0, 2)),
  );
  const machines = {};
  for (const line of readFileSync("data-source/pokeapi/machines.csv", "utf8").split("\n").slice(1)) {
    const [number, group, , move] = line.split(",").map(Number);
    if (!number || !english.has(String(move))) continue;
    const id = number > 100 ? `HM${String(number - 100).padStart(2, "0")}` : `TM${String(number).padStart(2, "0")}`;
    (machines[groups.get(String(group))] ??= {})[id] = english.get(String(move));
  }
  return machines;
})();

/** Gen 1's TM01–50 and HM01–05 (Red, Blue, Yellow) */
const GEN1_TMS = [
  "Mega Punch", "Razor Wind", "Swords Dance", "Whirlwind", "Mega Kick", "Toxic", "Horn Drill", "Body Slam", "Take Down", "Double-Edge",
  "Bubble Beam", "Water Gun", "Ice Beam", "Blizzard", "Hyper Beam", "Pay Day", "Submission", "Counter", "Seismic Toss", "Rage",
  "Mega Drain", "Solar Beam", "Dragon Rage", "Thunderbolt", "Thunder", "Earthquake", "Fissure", "Dig", "Psychic", "Teleport",
  "Mimic", "Double Team", "Reflect", "Bide", "Metronome", "Self-Destruct", "Egg Bomb", "Fire Blast", "Swift", "Skull Bash",
  "Soft-Boiled", "Dream Eater", "Sky Attack", "Rest", "Thunder Wave", "Psywave", "Explosion", "Rock Slide", "Tri Attack", "Substitute",
];
const GEN1_HMS = ["Cut", "Fly", "Surf", "Strength", "Flash"];
/** Gen 2's TM01–50 and HM01–07 (Gold, Silver, Crystal) */
const GEN2_TMS = [
  "Dynamic Punch", "Headbutt", "Curse", "Rollout", "Roar", "Toxic", "Zap Cannon", "Rock Smash", "Psych Up", "Hidden Power",
  "Sunny Day", "Sweet Scent", "Snore", "Blizzard", "Hyper Beam", "Icy Wind", "Protect", "Rain Dance", "Giga Drain", "Endure",
  "Frustration", "Solar Beam", "Iron Tail", "Dragon Breath", "Thunder", "Earthquake", "Return", "Dig", "Psychic", "Shadow Ball",
  "Mud-Slap", "Double Team", "Ice Punch", "Swagger", "Sleep Talk", "Sludge Bomb", "Sandstorm", "Fire Blast", "Swift", "Defense Curl",
  "Thunder Punch", "Dream Eater", "Detect", "Rest", "Attract", "Thief", "Steel Wing", "Fire Punch", "Fury Cutter", "Nightmare",
];
const GEN2_HMS = ["Cut", "Fly", "Surf", "Strength", "Flash", "Whirlpool", "Waterfall"];

/** Gen 3's TM01–50 and HM01–08 (Ruby to Emerald, FireRed and LeafGreen) */
const GEN3_TMS = [
  "Focus Punch", "Dragon Claw", "Water Pulse", "Calm Mind", "Roar", "Toxic", "Hail", "Bulk Up", "Bullet Seed", "Hidden Power",
  "Sunny Day", "Taunt", "Ice Beam", "Blizzard", "Hyper Beam", "Light Screen", "Protect", "Rain Dance", "Giga Drain", "Safeguard",
  "Frustration", "Solar Beam", "Iron Tail", "Thunderbolt", "Thunder", "Earthquake", "Return", "Dig", "Psychic", "Shadow Ball",
  "Brick Break", "Double Team", "Reflect", "Shock Wave", "Flamethrower", "Sludge Bomb", "Sandstorm", "Fire Blast", "Rock Tomb", "Aerial Ace",
  "Torment", "Facade", "Secret Power", "Rest", "Attract", "Thief", "Steel Wing", "Skill Swap", "Snatch", "Overheat",
];
const GEN3_HMS = ["Cut", "Fly", "Surf", "Strength", "Flash", "Rock Smash", "Waterfall", "Dive"];

/** Gen 4's TM01–92 and HM01–08, from HeartGold/SoulSilver's item constants ("TM_FOCUS_PUNCH  ITEM_TM01") */
const GEN4_MACHINES = (() => {
  const machines = {};
  for (const m of read("pokeheartgold/include/constants/items.h").matchAll(/^#define (?:TM|HM)_(\w+)\s+ITEM_((?:TM|HM)\d+)/gm)) {
    machines[m[2]] = moveName(m[1]);
  }
  return machines;
})();
// Gen 4's first 50 TMs are Gen 3's: a check on the list above
GEN3_TMS.forEach((move, i) => {
  const tm = `TM${String(i + 1).padStart(2, "0")}`;
  if (GEN4_MACHINES[tm] && key(GEN4_MACHINES[tm]) !== key(move)) throw new Error(`${tm}: ${move} in Gen 3, ${GEN4_MACHINES[tm]} in Gen 4`);
});

const tmNumber = (i) => String(i + 1).padStart(2, "0");
const machineTable = (tms, hms) => Object.fromEntries([...tms.map((m, i) => [`TM${tmNumber(i)}`, m]), ...hms.map((m, i) => [`HM${tmNumber(i)}`, m])]);
const GEN1_MACHINES = machineTable(GEN1_TMS, GEN1_HMS);
const GEN2_MACHINES = machineTable(GEN2_TMS, GEN2_HMS);
const GEN3_MACHINES = machineTable(GEN3_TMS, GEN3_HMS);
// The lists above against PokéAPI's
for (const [table, group] of [[GEN1_MACHINES, "red-blue"], [GEN2_MACHINES, "gold-silver"], [GEN3_MACHINES, "emerald"], [GEN4_MACHINES, "platinum"]]) {
  for (const [id, move] of Object.entries(table)) {
    const theirs = POKEAPI_MACHINES[group]?.[id];
    if (theirs && key(theirs) !== key(move)) throw new Error(`${group} ${id}: ${move} here, ${theirs} in PokéAPI`);
  }
}
/** The games whose machines get named, and how */
const MACHINES = {
  diamond: POKEAPI_MACHINES["diamond-pearl"], pearl: POKEAPI_MACHINES["diamond-pearl"],
  black: POKEAPI_MACHINES["black-white"], white: POKEAPI_MACHINES["black-white"],
  black2: POKEAPI_MACHINES["black-2-white-2"], white2: POKEAPI_MACHINES["black-2-white-2"],
  x: POKEAPI_MACHINES["x-y"], y: POKEAPI_MACHINES["x-y"],
  omegaruby: POKEAPI_MACHINES["omega-ruby-alpha-sapphire"], alphasapphire: POKEAPI_MACHINES["omega-ruby-alpha-sapphire"],
  sun: POKEAPI_MACHINES["sun-moon"], moon: POKEAPI_MACHINES["sun-moon"],
  ultrasun: POKEAPI_MACHINES["ultra-sun-ultra-moon"], ultramoon: POKEAPI_MACHINES["ultra-sun-ultra-moon"],
  red: GEN1_MACHINES, blue: GEN1_MACHINES, yellow: GEN1_MACHINES,
  gold: GEN2_MACHINES, silver: GEN2_MACHINES, crystal: GEN2_MACHINES,
  ruby: GEN3_MACHINES, sapphire: GEN3_MACHINES, emerald: GEN3_MACHINES, firered: GEN3_MACHINES, leafgreen: GEN3_MACHINES,
  "inclement-emerald": GEN3_MACHINES,
  platinum: GEN4_MACHINES, "renegade-platinum": GEN4_MACHINES,
  // HeartGold/SoulSilver's HM05 is Whirlpool (the constants keep Diamond/Pearl's Defog)
  heartgold: { ...GEN4_MACHINES, HM05: "Whirlpool" }, soulsilver: { ...GEN4_MACHINES, HM05: "Whirlpool" },
  "sacred-gold": { ...GEN4_MACHINES, HM05: "Whirlpool" }, "storm-silver": { ...GEN4_MACHINES, HM05: "Whirlpool" },
};

/** "TM12" → "TM12 Taunt", "TM Earthquake" → "TM26 Earthquake"; anything else as it is */
function machineName(name, machines) {
  if (!machines) return name;
  const numbered = name.match(/^(TM|HM) ?(\d+)$/);
  if (numbered) {
    const id = `${numbered[1]}${numbered[2].padStart(2, "0")}`;
    return machines[id] ? `${id} ${machines[id]}` : name;
  }
  const named = name.match(/^(TM|HM) ([A-Za-z].*)$/);
  if (named) {
    const id = Object.keys(machines).find((m) => m.startsWith(named[1]) && key(machines[m]) === key(named[2]));
    if (!id) throw new Error(`${name}: not in this game's TM list`);
    return `${id} ${machines[id]}`;
  }
  return name;
}

mkdirSync(OUT, { recursive: true });

// ---------- Games with a builder of their own ----------
// scripts/area-details/<file>.mjs: `export const games = ["x", "y"]` and `export default function
// build(areas, gameId)`, which returns the same maps as the builders above ({ place, trainers,
// items, follow? }), or null when its sources aren't in data-source/ (the file is then kept).
const OWN_BUILDERS = {};
for (const file of existsSync("scripts/area-details") ? readdirSync("scripts/area-details").filter((f) => f.endsWith(".mjs")).sort() : []) {
  const module = await import(`./area-details/${file}`);
  for (const gameId of module.games) OWN_BUILDERS[gameId] = (areas) => module.default(areas, gameId);
}

for (const [gameId, build] of [...Object.entries(GAMES), ...Object.entries(HACKS), ...Object.entries(OWN_BUILDERS)]) {
  const { areas } = JSON.parse(readFileSync(`src/data/encounters/${gameId}.json`, "utf8"));
  // Battles the roadmap already shows as milestones (leaders, rivals...) aren't listed again.
  const { milestones } = JSON.parse(readFileSync(`src/data/milestones/${gameId}.json`, "utf8"));
  // (Not "Grunt", from "Executive Ariana & Grunt": every other grunt would go too.)
  const names = milestones.flatMap((m) => m.name.split(/\s*(?:&|,|\bor\b)\s*/));
  const bosses = new Set(names.map(key).filter((k) => k !== "grunt"));
  const areaFor = makeAreaMatcher(areas);
  const areaByName = new Map(areas.map((a) => [key(a.name), a.id]));
  /** [area id, the place's own name to show, if it isn't the area's] for a place, or null. */
  const placeFor = (place) => {
    const k = key(place);
    if (areaByName.has(k)) return [areaByName.get(k), null];
    const attached = ATTACH.find(([p]) => k.startsWith(p));
    const areaId = attached?.[1].map((name) => areaByName.get(name)).find(Boolean);
    if (areaId) return [areaId, attached[1].includes(key(attached[2])) ? null : attached[2]];
    const direct = areaFor(place);
    // (Only found by an area name it starts with: "Eterna Gym" → Eterna City)
    return direct ? [direct, null, true] : null;
  };

  const details = {};
  const unplaced = new Set();
  let trainerCount = 0;
  let itemCount = 0;
  // The last area something was placed in: a doc's places come in story order, so a place
  // that isn't an area (a gym, a building) goes with the one before it.
  let previous = null;
  const maps = build(areas);
  if (!maps) {
    console.log(`Skipping ${gameId}: its sources aren't in data-source/`);
    continue;
  }
  for (const map of maps) {
    if (!map.trainers.length && !map.items.length) continue;
    // A place, or for the docs [sub-place, place] ("Oreburgh Gym" in "Oreburgh City").
    const candidates = [map.place].flat();
    let placed = null;
    for (const [i, candidate] of candidates.entries()) {
      placed = placeFor(candidate);
      if (!placed) continue;
      // Found by the place it's in: show the sub-place's name, unless it's just a part of it.
      // So is a doc's sub-place found by the area name it starts with ("Eterna Gym" → Eterna City).
      const subPlace = i > 0 || (placed[2] && candidates.length > 1);
      if (subPlace && !placed[1] && !PART_OF_AREA.test(candidates[0])) placed = [placed[0], candidates[0]];
      break;
    }
    if (!placed && map.follow && previous) placed = [previous, candidates[0]];
    if (!placed) {
      unplaced.add(candidates.join(" ~ "));
      continue;
    }
    if (map.follow) previous = placed[0];
    const [areaId, place] = placed;
    const entry = (details[areaId] ??= { trainers: [], items: [] });
    const at = place ? { place } : {};
    for (const t of map.trainers) {
      // Rivals, leaders and the like are milestones already.
      if (/RIVAL|LEADER|ELITE|CHAMPION|EXECUTIVE|COMMANDER|BOSS/.test(t.className ?? "")) continue;
      const person = key(t.name.split(" ").pop());
      // (`keep`: a later fight with someone the roadmap has a battle for, e.g. a post-game rematch)
      if (!t.keep && (bosses.has(person) || bosses.has(key(t.name)))) continue;
      // The same trainer can stand on several maps of one area (or be listed twice for a
      // rematch); keep the first.
      const signature = `${t.name}|${t.mons.map((m) => m.join(":")).join(",")}`;
      if (entry.trainers.some((x) => `${x.name}|${x.mons.map((m) => m.join(":")).join(",")}` === signature)) continue;
      entry.trainers.push({ name: t.name, mons: t.mons, ...(t.relative ? { relative: t.relative } : {}), ...(t.note ? { note: t.note } : {}), ...at });
      trainerCount++;
    }
    entry.items.push(...map.items.map((item) => ({ ...item, name: machineName(item.name, MACHINES[gameId]), ...at })));
    itemCount += map.items.length;
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}${gameId}.json`, JSON.stringify(details) + "\n");
  console.log(
    `${gameId}: ${trainerCount} trainers and ${itemCount} items in ${Object.keys(details).length} areas` +
      (unplaced.size ? ` (not on the roadmap: ${[...unplaced].slice(0, 12).join(", ")}${unplaced.size > 12 ? "…" : ""})` : ""),
  );
}
