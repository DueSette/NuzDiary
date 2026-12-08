// Reads trainer parties from the pret decompilations (data-source/decomps, see
// download-data.mjs) and works out each Pokémon's exact IVs, nature, gender and ability slot,
// the same way the games do when a battle starts.
//
//   Gen 2: DVs are set per trainer class; gender follows from the Attack and Speed DVs.
//   Gen 3: the personality value comes from a running sum of the trainer's and species' name
//          bytes (in the game's own text encoding); nature = PV % 25.
//   Gen 4: the personality value comes from the DS's random number generator, seeded with
//          difficulty + level + species + trainer id and stepped once per trainer class number.

import { existsSync, readdirSync, readFileSync } from "node:fs";

const ROOT = "data-source/decomps/";
const read = (path) => readFileSync(ROOT + path, "utf8");

const NATURES = [
  "Hardy", "Lonely", "Brave", "Adamant", "Naughty", "Bold", "Docile", "Relaxed", "Impish", "Lax",
  "Timid", "Hasty", "Serious", "Jolly", "Naive", "Modest", "Mild", "Quiet", "Bashful", "Rash",
  "Calm", "Gentle", "Sassy", "Careful", "Quirky",
];
/** PokéAPI's gender rate (eighths female, -1 genderless) → the games' gender ratio byte. */
const GENDER_RATIO = { "-1": 255, 0: 0, 1: 31, 2: 63, 4: 127, 6: 191, 7: 223, 8: 254 };

/** Gen 3–4: a Pokémon is female when its ratio is above the personality value's low byte. */
function genderFromPid(pid, ratio) {
  if (ratio === 255) return undefined;
  if (ratio === 0) return "male";
  if (ratio === 254) return "female";
  return ratio > (pid & 0xff) ? "female" : "male";
}

/** A Gen 2–4 constant name ("SPECIES_MR_MIME", "NIDORAN_F") → { name, dex } from species.json. */
function makeSpeciesLookup(species) {
  const key = (s) => s.toLowerCase().replace(/^species_/, "").replace(/[^a-z0-9]/g, "");
  const byKey = new Map(species.map((name, index) => [key(name), { name, dex: index + 1 }]));
  byKey.set("nidoranf", { name: "Nidoran♀", dex: 29 });
  byKey.set("nidoranm", { name: "Nidoran♂", dex: 32 });
  return (constant) => byKey.get(key(constant));
}

// ---------- Gen 2 ----------

function gen2(repo, lookup, genderRates) {
  // "dn  9, 10,  7,  7 ; FALKNER" → atk, def, spd, spc DVs for that class
  const dvs = {};
  for (const m of read(`${repo}/data/trainers/dvs.asm`).matchAll(/dn\s+(\d+),\s*(\d+),\s*(\d+),\s*(\d+)\s*;\s*(\w+)/g)) {
    dvs[m[5]] = m.slice(1, 5).map(Number);
  }
  const trainers = [];
  let trainer = null;
  for (const line of read(`${repo}/data/trainers/parties.asm`).split("\n")) {
    const head = line.match(/^\s*;\s*(\w+) \((\d+)\)/);
    if (head) {
      trainer = { className: head[1], name: head[1], index: Number(head[2]), mons: [] };
      trainers.push(trainer);
      continue;
    }
    const trainerName = trainer && line.match(/^\s*db\s+"([^"@]*)@"/);
    if (trainerName) trainer.trainerName = trainerName[1];
    const mon = trainer && line.match(/^\s*db\s+(\d+),\s*(\w+)/);
    if (!mon) continue;
    const species = lookup(mon[2]);
    const classDvs = dvs[trainer.className];
    if (!species || !classDvs) continue;
    const [atk, def, spe, spc] = classDvs;
    const hp = ((atk & 1) << 3) | ((def & 1) << 2) | ((spe & 1) << 1) | (spc & 1);
    // Gen 2 gender: female when (Attack DV << 4 | Speed DV) is at or below the ratio.
    const ratio = GENDER_RATIO[genderRates[species.name]];
    const gender = ratio === 255 ? undefined : ratio === 0 ? "male" : ratio === 254 ? "female" : ((atk << 4) | spe) <= ratio ? "female" : "male";
    trainer.mons.push({ species: species.name, level: Number(mon[1]), ivs: [hp, atk, def, spc, spc, spe], gender });
  }
  return trainers;
}

// ---------- Gen 3 ----------

/** Text → bytes in the GBA games' encoding (charmap.txt), for the name hash. */
function makeEncoder() {
  const map = {};
  for (const m of read("pokeruby/charmap.txt").matchAll(/^'(\\'|.)'\s*=\s*([0-9A-F]{2})\s*$/gm)) {
    map[m[1] === "\\'" ? "'" : m[1]] = parseInt(m[2], 16);
  }
  map["’"] = map["'"];
  return (text) =>
    [...text].map((c) => {
      if (map[c] === undefined) throw new Error(`No GBA character for "${c}" in "${text}"`);
      return map[c];
    });
}

function gen3(repo, headersFile, lookup, genderRates, abilities) {
  const encode = makeEncoder();
  const sum = (text) => encode(text).reduce((a, b) => a + b, 0);

  // Parties: "sParty_Roxanne1[] = { { .iv = 100, .lvl = 12, .species = SPECIES_GEODUDE, ... }, ... };"
  const parties = {};
  for (const m of read(`${repo}/src/data/trainer_parties.h`).matchAll(/(\w+)\[\]\s*=\s*\{([\s\S]*?)\n\};/g)) {
    parties[m[1]] = [...m[2].matchAll(/\.iv\s*=\s*(\d+),\s*\.(?:lvl|level)\s*=\s*(\d+),\s*\.species\s*=\s*(\w+)/g)].map((p) => ({
      iv: Number(p[1]),
      level: Number(p[2]),
      species: p[3],
    }));
  }

  const trainers = [];
  for (const m of read(`${repo}/${headersFile}`).matchAll(/\[(TRAINER_\w+)\]\s*=\s*\{([\s\S]*?)\n\s*\},/g)) {
    const body = m[2];
    const name = body.match(/\.trainerName\s*=\s*_\("([^"]*)"\)/)?.[1];
    const partyName = body.match(/\.party\s*=\s*(?:\w+\((\w+)\)|\{\s*\.\w+\s*=\s*(\w+)\s*\})/);
    const party = partyName && parties[partyName[1] ?? partyName[2]];
    if (!name || !party?.length) continue;
    const female = /F_TRAINER_FEMALE/.test(body.match(/\.encounterMusic_gender\s*=\s*([^,]+)/)?.[1] ?? "");
    const double = /\.doubleBattle\s*=\s*TRUE/.test(body);

    // CreateNPCTrainerParty: the hash is never reset, so every Pokémon adds the trainer's
    // name again plus its own species name, and later Pokémon depend on earlier ones.
    let nameHash = 0;
    const mons = [];
    for (const mon of party) {
      const species = lookup(mon.species);
      if (!species) continue;
      nameHash += sum(name) + sum(species.name.toUpperCase());
      const pid = ((double ? 0x80 : female ? 0x78 : 0x88) + nameHash * 256) >>> 0;
      mons.push(described(species.name, mon.level, Math.floor((mon.iv * 31) / 255), pid, genderRates, abilities));
    }
    trainers.push({ id: m[1], name, className: body.match(/\.trainerClass\s*=\s*(\w+)/)?.[1], mons });
  }
  return trainers;
}

/** IVs, nature, gender and ability from a personality value (Gen 3–4). */
function described(species, level, iv, pid, genderRates, abilities) {
  const list = abilities[species] ?? [];
  // The low bit picks the second ability, when the species has one.
  const ability = list.length > 1 && pid & 1 ? list[1] : list[0];
  return {
    species,
    level,
    ivs: iv,
    nature: NATURES[pid % 25],
    gender: genderFromPid(pid, GENDER_RATIO[genderRates[species]]),
    ability,
  };
}

// ---------- Gen 4 ----------

/** The DS games' linear congruential RNG; returns the new state and its top 16 bits. */
function lcrng(state) {
  const next = (Math.imul(state, 0x41c64e6d) + 0x6073) >>> 0;
  return [next, next >>> 16];
}

/** personality value = (RNG output after `classId` steps from the seed) << 8, plus the gender byte. */
function gen4Pid(seed, classId, genderByte) {
  let state = seed >>> 0;
  let value = state;
  for (let i = 0; i < classId; i++) [state, value] = lcrng(state);
  return ((value << 8) + genderByte) >>> 0;
}

/** "#define TRAINER_CLASS_LEADER_ROARK 62" → { TRAINER_CLASS_LEADER_ROARK: 62 } */
function defines(text, prefix) {
  return Object.fromEntries([...text.matchAll(new RegExp(`#define\\s+(${prefix}\\w+)\\s+(\\d+)`, "g"))].map((m) => [m[1], Number(m[2])]));
}

/** A class gender table, one entry per line: either "/\* NAME *\/ value," or "value, // NAME". */
function genderTable(text, tableName, femaleValue) {
  const body = text.slice(text.indexOf(tableName)).split("};")[0];
  return [...body.matchAll(/(?:\/\*\s*(\w+)\s*\*\/\s*(\w+)|(\w+),\s*\/\/\s*(\w+))/g)].map((m) => ({
    className: m[1] ?? m[4],
    female: (m[2] ?? m[3]) === femaleValue,
  }));
}

function diamondPearl(lookup, genderRates, abilities) {
  const classes = defines(read("pokediamond/include/constants/trainer_classes.h"), "TRAINER_CLASS_");
  const female = new Set(
    genderTable(read("pokediamond/arm9/src/trainer_data.c"), "sTrainerClassGenderCountTbl", "1").filter((c) => c.female).map((c) => c.className),
  );
  return JSON.parse(read("pokediamond/files/poketool/trainer/trdata.json")).trdata.map((t) => ({
    id: t.index,
    name: t.name.replace("{TRNAME}", ""),
    mons: t.party.flatMap((mon) => {
      const species = lookup(mon.species);
      if (!species) return [];
      const seed = mon.difficulty + mon.level + species.dex + t.index;
      const pid = gen4Pid(seed, classes[t.class], female.has(t.class) ? 0x78 : 0x88);
      return [described(species.name, mon.level, Math.floor((mon.difficulty * 31) / 255), pid, genderRates, abilities)];
    }),
  }));
}

function platinum(lookup, genderRates, abilities) {
  const trainerIds = read("pokeplatinum/generated/trainers.txt").trim().split("\n");
  const classIds = read("pokeplatinum/generated/trainer_classes.txt").trim().split("\n");
  const female = new Set(
    [...read("pokeplatinum/include/data/trainer_class_genders.h").matchAll(/\[(\w+)\]\s*=\s*GENDER_FEMALE/g)].map((m) => m[1]),
  );
  const dir = `${ROOT}pokeplatinum/res/trainers/data/`;
  const trainers = [];
  for (const file of existsSync(dir) ? readdirSync(dir) : []) {
    const t = JSON.parse(readFileSync(dir + file, "utf8"));
    // The trainer id is its line in trainers.txt; the file is named after it.
    const id = trainerIds.indexOf(`TRAINER_${file.replace(/\.json$/, "").toUpperCase()}`);
    const classId = classIds.indexOf(t.class);
    if (id < 0 || classId < 0) continue;
    trainers.push({
      id,
      constant: `TRAINER_${file.replace(/\.json$/, "").toUpperCase()}`,
      className: t.class,
      name: t.name,
      mons: t.party.flatMap((mon) => {
        const species = lookup(mon.species);
        if (!species) return [];
        const seed = mon.iv_scale + mon.level + species.dex + id;
        const pid = gen4Pid(seed, classId, female.has(t.class) ? 0x78 : 0x88);
        return [described(species.name, mon.level, Math.floor((mon.iv_scale * 31) / 255), pid, genderRates, abilities)];
      }),
    });
  }
  return trainers;
}

function heartGoldSoulSilver(lookup, genderRates, abilities) {
  const classes = defines(read("pokeheartgold/include/constants/trainer_class.h"), "TRAINERCLASS_");
  const female = new Set(
    genderTable(read("pokeheartgold/src/trainer_data.c"), "sTrainerGenders", "TRAINER_FEMALE").filter((c) => c.female).map((c) => c.className),
  );
  const OVERRIDE = { OFF: 0, MALE: 1, FEMALE: 2, FIRST: 1, SECOND: 2 };
  return JSON.parse(read("pokeheartgold/files/poketool/trainer/trainers.json")).trainers.map((t, id) => {
    // Quirk kept from the game: this byte isn't reset between Pokémon, so a gender override
    // on one Pokémon carries over to the ones after it.
    let genderByte = female.has(t.class) ? 0x78 : 0x88;
    return {
      id,
      className: t.class,
      name: t.name.replace("{TRNAME}", ""),
      mons: t.party.flatMap((mon) => {
        const species = lookup(mon.species);
        if (!species) return [];
        const genderOverride = OVERRIDE[mon.genderOverride?.split("_").pop()] ?? 0;
        const abilityOverride = OVERRIDE[mon.abilityOverride?.split("_").pop()] ?? 0;
        if (genderOverride || abilityOverride) {
          if (genderOverride) genderByte = (GENDER_RATIO[genderRates[species.name]] + (genderOverride === 1 ? 2 : -2)) >>> 0;
          if (abilityOverride === 1) genderByte = (genderByte & ~1) >>> 0;
          else if (abilityOverride === 2) genderByte = (genderByte | 1) >>> 0;
        }
        const seed = mon.difficulty + mon.level + species.dex + id;
        const pid = gen4Pid(seed, classes[t.class], genderByte);
        return [described(species.name, mon.level, Math.floor((mon.difficulty * 31) / 255), pid, genderRates, abilities)];
      }),
    };
  });
}

// ---------- Entry point ----------

/**
 * Every trainer in a game, with each Pokémon's exact build, or null when the game isn't covered.
 * `species` is species.json; `dex` is the game's Pokédex (for gender rates and ability lists).
 */
export { makeSpeciesLookup };

export function decompTrainers(gameKey, species, dex) {
  const lookup = makeSpeciesLookup(species);
  const genderRates = Object.fromEntries(Object.entries(dex.species).map(([n, s]) => [n, s.genderRate]));
  const abilities = Object.fromEntries(
    Object.entries(dex.species).map(([n, s]) => [n, s.abilities.filter(([, hidden]) => !hidden).map(([a]) => a)]),
  );
  switch (gameKey) {
    case "gold-silver": return gen2("pokegold", lookup, genderRates);
    case "crystal": return gen2("pokecrystal", lookup, genderRates);
    case "ruby-sapphire": return gen3("pokeruby", "src/data/trainers_en.h", lookup, genderRates, abilities);
    case "emerald": return gen3("pokeemerald", "src/data/trainers.h", lookup, genderRates, abilities);
    case "firered-leafgreen": return gen3("pokefirered", "src/data/trainers.h", lookup, genderRates, abilities);
    case "diamond-pearl": return diamondPearl(lookup, genderRates, abilities);
    case "platinum": return platinum(lookup, genderRates, abilities);
    case "heartgold-soulsilver": return heartGoldSoulSilver(lookup, genderRates, abilities);
    default: return null;
  }
}
