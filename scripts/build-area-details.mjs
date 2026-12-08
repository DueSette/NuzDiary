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
// keeps in binary only). ROM hacks change trainers and items, so they aren't covered yet.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { decompTrainers, makeSpeciesLookup } from "./decomp-trainers.mjs";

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

function gen3(repo, dexId, itemScriptsFile) {
  const dex = JSON.parse(readFileSync(`src/data/dex/${dexId}.json`, "utf8"));
  const trainersById = new Map(decompTrainers(dexId, speciesList, dex).map((t) => [t.id, t]));
  // "Route104_EventScript_ItemPokeBall::\n\tfinditem ITEM_POKE_BALL"
  const itemScripts = Object.fromEntries(
    [...read(`${repo}/${itemScriptsFile}`).matchAll(/^(\w+)::?\s*\n\s*\w+\s+(ITEM_\w+)/gm)].map((m) => [m[1], m[2]]),
  );
  const maps = [];
  for (const dir of list(`${repo}/data/maps`)) {
    if (!existsSync(`${ROOT}${repo}/data/maps/${dir}/map.json`)) continue;
    const map = JSON.parse(read(`${repo}/data/maps/${dir}/map.json`));
    const scripts = existsSync(`${ROOT}${repo}/data/maps/${dir}/scripts.inc`) ? read(`${repo}/data/maps/${dir}/scripts.inc`) : "";
    const body = (label) => scripts.split(new RegExp(`^${label}::?`, "m"))[1]?.split(/^\w+::?/m)[0] ?? "";
    const trainers = [];
    const items = [];
    for (const o of map.object_events ?? []) {
      if (o.trainer_type && o.trainer_type !== "TRAINER_TYPE_NONE" && o.trainer_type !== "0") {
        const id = body(o.script).match(/trainerbattle\w*\s+(?:TRAINER_BATTLE_\w+,\s*)?(TRAINER_\w+)/)?.[1];
        const trainer = id && trainersById.get(id);
        if (trainer?.mons.length) {
          trainers.push({ name: trainerLabel(trainer.className, trainer.name), className: trainer.className, mons: trainer.mons.map((mon) => [mon.species, mon.level]) });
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

mkdirSync(OUT, { recursive: true });
for (const [gameId, build] of Object.entries(GAMES)) {
  const { areas } = JSON.parse(readFileSync(`src/data/encounters/${gameId}.json`, "utf8"));
  // Battles the roadmap already shows as milestones (leaders, rivals...) aren't listed again.
  const { milestones } = JSON.parse(readFileSync(`src/data/milestones/${gameId}.json`, "utf8"));
  // (Not "Grunt", from "Executive Ariana & Grunt": every other grunt would go too.)
  const bosses = new Set(milestones.flatMap((m) => m.name.split(/\s*(?:&|,|\bor\b)\s*/).map(key)).filter((k) => k !== "grunt"));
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
    return direct ? [direct, null] : null;
  };

  const details = {};
  const unplaced = new Set();
  let trainerCount = 0;
  let itemCount = 0;
  for (const map of build()) {
    if (!map.trainers.length && !map.items.length) continue;
    const placed = placeFor(map.place);
    if (!placed) {
      unplaced.add(map.place);
      continue;
    }
    const [areaId, place] = placed;
    const entry = (details[areaId] ??= { trainers: [], items: [] });
    const at = place ? { place } : {};
    for (const t of map.trainers) {
      // Rivals, leaders and the like are milestones already.
      if (/RIVAL|LEADER|ELITE|CHAMPION|EXECUTIVE|COMMANDER|BOSS/.test(t.className ?? "")) continue;
      const person = key(t.name.split(" ").pop());
      if (bosses.has(person) || bosses.has(key(t.name))) continue;
      // The same trainer can stand on several maps of one area (or be listed twice for a
      // rematch); keep the first.
      const signature = `${t.name}|${t.mons.map((m) => m.join(":")).join(",")}`;
      if (entry.trainers.some((x) => `${x.name}|${x.mons.map((m) => m.join(":")).join(",")}` === signature)) continue;
      entry.trainers.push({ name: t.name, mons: t.mons, ...at });
      trainerCount++;
    }
    entry.items.push(...map.items.map((item) => ({ ...item, ...at })));
    itemCount += map.items.length;
  }
  writeFileSync(`${OUT}${gameId}.json`, JSON.stringify(details) + "\n");
  console.log(
    `${gameId}: ${trainerCount} trainers and ${itemCount} items in ${Object.keys(details).length} areas` +
      (unplaced.size ? ` (not on the roadmap: ${[...unplaced].slice(0, 12).join(", ")}${unplaced.size > 12 ? "…" : ""})` : ""),
  );
}
