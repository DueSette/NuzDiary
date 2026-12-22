// Builds each game's milestones (major battles in story order, with full teams) from
// nuzlocke.app's data (github.com/domtronn/nuzlocke.app, BSD 3-Clause; see CREDITS.md).
//
//   npm run data:download   # also fetches league.json, routes.json and games.json
//   npm run data:build      # also writes src/data/milestones/<game or hack>.json
//
// routes.json lists each game's areas with its battles in between, so it gives the order;
// league.json has the trainers and their teams.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { placeMilestones } from "./place-milestones.mjs";
import { trainerSprites } from "./trainer-sprites.mjs";
import { decompTrainers } from "./decomp-trainers.mjs";
import { readCsv } from "./pokeapi-csv.mjs";
import { regionalForm, speciesName, unknownSpecies as unknown } from "./species-names.mjs";
import { correctTeam } from "./team-corrections.mjs";
import { UNBOUND_MODES, haveUnboundDocs, matchBosses, unboundBosses } from "./unbound-bosses.mjs";
import { RUN_AND_BUN_ADDED, RUN_AND_BUN_NAMES, runAndBunParties, runAndBunTeam } from "./run-and-bun-sets.mjs";

const SRC = "data-source/nuzlocke-app/";
const OUT = "src/data/milestones/";
const read = (name) => JSON.parse(readFileSync(`${SRC}${name}`, "utf8"));
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const routes = read("routes.json");
const league = read("league.json");
const games = read("games.json");

// Mistakes in nuzlocke.app's route lists. Run & Bun's Victory Road rematch with Winstrate Vito
// points at his first battle (mb2, level 48) instead of the rematch (mb3, level 97).
for (const battle of routes.emrunbun) {
  if (battle.value === "mb2" && battle.name === "Victory Road") battle.value = "mb3";
}
// Names nuzlocke.app misspells
for (const entry of routes.emkaizo) entry.name = entry.name.replace(/^Foretree\b/, "Fortree");
// Emerald Kaizo's list has the Mt. Chimney battles (Lv. 37–39) right after Rustboro; in the story
// they come after Fallarbor and Route 114, on the way down to Jagged Pass.
{
  const kaizo = routes.emkaizo;
  const chimney = kaizo.filter((entry) => entry.name === "Mt. Chimney" && entry.type === "gym");
  routes.emkaizo = kaizo.filter((entry) => !chimney.includes(entry));
  routes.emkaizo.splice(routes.emkaizo.findIndex((entry) => entry.name === "Jagged Pass"), 0, ...chimney);
}
for (const trainers of Object.values(league)) {
  for (const trainer of Object.values(trainers)) {
    if (trainer?.name === "Ghestsis") trainer.name = "Ghetsis";
  }
}
// New Generations' list misspells a few places
const NEWGEN_PLACES = { "Viridan Forest": "Viridian Forest", "Seafom Islands": "Seafoam Islands", "Safari zone": "Safari Zone", "Vermillion City Gym": "Vermilion City Gym", "Fuschia City Gym": "Fuchsia City Gym" };
for (const entry of routes.newgen) entry.name = NEWGEN_PLACES[entry.name] ?? entry.name;
// Glazed's list misspells a few places
const GLAZED_PLACES = { "OceanView Power Plant": "Oceanview Power Plant", "Whirl Islandspokemon": "Whirl Islands", "Ilex Forst": "Ilex Forest", "Nitor Isle": "Nitro Isle" };
for (const entry of routes.glazed) entry.name = GLAZED_PLACES[entry.name] ?? entry.name;
// Glazed: its Route 39 rival battle points at the Path of Victory one (rch_3) instead of its own
// (rch_4, whose team nuzlocke.app doesn't have); "Spark" in Cianwood's Dojo is Sparky.
{
  const route39 = routes.glazed.find((e) => e.value === "rch_3" && e.name === "Route 39");
  if (route39) route39.value = "rch_4";
  if (league.glazed.mb_9?.name === "Spark") league.glazed.mb_9.name = "Sparky";
  if (league.glazed.mb_red) league.glazed.mb_red.name = "Red";
}
// New Generations: "Gym Leader Joey" → Joey; its Team Rocket Admins have descriptions for names;
// its rival is "Rival", called Blue as in FireRed.
for (const trainer of Object.values(league.newgen)) {
  trainer.name = trainer.name.replace(/^Gym Leaders? /, "").replace(/^Admin\b.*/, "Rocket Admin").replace(/^Rival$/, "Blue").replace(/^Champion$/, "Champion Blue");
}
// Battles its list leaves out: the first rival battle (in Oak's lab), the Rocket Hideout Admins
// after Celadon's Gym, and the Admin in Silph Co. before the rival there.
{
  const list = routes.newgen;
  const insert = (index, entries) => list.splice(index, 0, ...entries.map(([value, name, group]) => ({ type: "gym", name, value, group })));
  insert(list.findIndex((e) => e.name === "Route 1"), [["r1", "Pallet Town", "rival"]]);
  insert(list.findIndex((e) => e.value === "4_c") + 1, [["v_1", "Rocket Hideout", "evil-team"], ["v_2", "Rocket Hideout", "evil-team"], ["v_3", "Rocket Hideout", "evil-team"]]);
  insert(list.findIndex((e) => e.value === "r5"), [["v_1silph", "Silph Co", "evil-team"]]);
}
// Run & Bun battles nuzlocke.app leaves out, with their teams from dekzeh's calc (run-and-bun-sets.mjs)
if (existsSync("data-source/hacks/run-and-bun/gen8.js")) {
  for (const [id, name, location, group, before] of RUN_AND_BUN_ADDED) {
    const at = routes.emrunbun.findIndex((entry) => entry.value === before);
    routes.emrunbun.splice(at, 0, { type: "gym", name: location, value: id, group, boss: name });
    league.emrunbun[id] = { name, pokemon: [] };
  }
}

// NuzDiary game/hack id → nuzlocke.app game id (its key in routes.json and games.json).
// Black 2 / White 2 and Redux have Normal and Challenge mode teams. The main file uses
// Normal's; Redux also gets a file per other mode (see REDUX_MODES below).
const DATASETS = {
  red: "red", blue: "blue", yellow: "yel",
  gold: "gold", silver: "silv", crystal: "crys",
  ruby: "ruby", sapphire: "saph", emerald: "em", firered: "fr", leafgreen: "lg",
  diamond: "d", pearl: "p", platinum: "pt", heartgold: "hg", soulsilver: "ss",
  black: "bl", white: "wh", black2: "bl2", white2: "wh2",
  x: "x", y: "y", omegaruby: "or", alphasapphire: "as", sun: "sun", moon: "moon", ultrasun: "usun", ultramoon: "umoon",
  sword: "sw", shield: "sh", brilliantdiamond: "bd", shiningpearl: "sp", scarlet: "sc", violet: "vi",
  "renegade-platinum": "renplat", "sacred-gold": "sacredgold", "storm-silver": "stormsilv",
  "blaze-black": "blaze", "volt-white": "volt",
  "blaze-black-2-redux": "blazevolt2", "volt-white-2-redux": "blazevolt2",
  "inclement-emerald": "incem", "run-and-bun": "emrunbun", "rising-ruby": "rrss", "sinking-sapphire": "ssaph",
  "radical-red": "radred", unbound: "unbound", "emerald-kaizo": "emkaizo", "new-generations": "newgen", glazed: "glazed", "blazing-emerald": "blazingem",
};

/** "rock-tomb" → "Rock Tomb" */
const title = (id) => id.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

// Move and ability identifiers → PokéAPI's English names ("u-turn" → "U-turn"), so they match
// the Pokédex files (scripts/build-dex.mjs).
const englishNames = (table, names, idKey) => {
  const byId = Object.fromEntries(
    readCsv(`data-source/pokeapi/${names}.csv`).filter((n) => n.local_language_id === "9").map((n) => [n[idKey], n.name]),
  );
  return Object.fromEntries(readCsv(`data-source/pokeapi/${table}.csv`).map((r) => [r.identifier, byId[r.id]]));
};
const moveNames = englishNames("moves", "move_names", "move_id");
const abilityNames = englishNames("abilities", "ability_names", "ability_id");

// What's known about trainer Pokémon's IVs and natures in each game. EVs are always 0: in-game
// trainers don't get any until Gen 7 (and Gen 1–2 trainers have no Stat Experience).
// IV ranges are [min, max] for every stat; Gen 1–2 use DVs (0–15).
const GEN1 = { ivs: [[8, 8], [9, 9], [8, 8], [8, 8], [8, 8], [8, 8]], natures: "none", note: "Gen 1 trainers all have the same DVs (Attack 9, others 8) and no Stat Experience." };
const GEN2 = { ivs: [0, 15], natures: "none", note: "Gen 2 trainers' DVs are set per trainer class, worked out from the pret decompilation. Pokémon not found there show ranges." };
const DECOMP = { ivs: [0, 31], natures: "set", note: "Exact IVs, natures, genders and abilities, worked out from the pret decompilation the way the game does it. Pokémon not found there show ranges." };
const VANILLA = { ivs: [0, 31], natures: "unknown", note: "Each trainer's IVs and their Pokémon's natures are fixed in the game files but aren't in the data yet, so stats are shown as ranges." };
const TRAINER_STATS = {
  red: GEN1, blue: GEN1, yellow: GEN1, gold: GEN2, silver: GEN2, crystal: GEN2,
  ruby: DECOMP, sapphire: DECOMP, emerald: DECOMP, firered: DECOMP, leafgreen: DECOMP,
  diamond: DECOMP, pearl: DECOMP, platinum: DECOMP, heartgold: DECOMP, soulsilver: DECOMP,
  "renegade-platinum": { ivs: [31, 31], natures: "set", note: "Drayano's docs: important trainers use high-IV Pokémon (shown as 31) with set natures. A '?' nature in the docs means it wasn't set." },
  "sacred-gold": { ...VANILLA, note: "The docs don't list IVs or natures, so stats are shown as ranges." },
  "storm-silver": { ...VANILLA, note: "The docs don't list IVs or natures, so stats are shown as ranges." },
  "blaze-black-2-redux": { ivs: [30, 31], natures: "random", note: "Drayano's docs: strong trainers have 30–31 IVs, random natures and no EVs." },
  "volt-white-2-redux": { ivs: [30, 31], natures: "random", note: "Drayano's docs: strong trainers have 30–31 IVs, random natures and no EVs." },
  "run-and-bun": { ivs: [31, 31], natures: "set", note: "dekzeh's calc gives each Pokémon's nature, and IVs where they aren't 31. EVs aren't listed, so stats assume none." },
};

// Renegade Platinum's trainer doc sets natures (and sometimes IVs) for important battles:
// "Nosepass (Lv. 15) @ Smooth Rock / Modest / Sturdy / Stealth Rock, Sandstorm, ...".
// Keyed by species + level + moves, which tells the same trainer's Pokémon apart.
const rpDetails = new Map();
const memberKey = (species, level, moves) => `${species}|${level}|${moves.map((m) => m.toLowerCase().replace(/[^a-z]/g, "")).join(",")}`;
for (const line of readFileSync("data-source/hacks/renegade-platinum-trainers.txt", "utf8").split(/\r?\n/)) {
  const m = line.match(/^(.+?) \(Lv\. (\d+)(?:, (\d+) IV)?\) @ .+?\/\s*(.+?)\s*\/\s*.+?\/\s*(.+)$/);
  if (!m) continue;
  const [, species, level, ivs, nature, moves] = m;
  rpDetails.set(memberKey(species.trim().toLowerCase(), level, moves.split(",")), {
    nature: nature === "?" ? undefined : nature,
    ivs: ivs === undefined ? undefined : Number(ivs),
  });
}

// Drayano's trainer docs list each trainer's party on one line ("Leader Falkner   Doduo Lv. 12,
// Farfetch'd Lv. 12, ..."). nuzlocke.app's teams for these hacks are checked against them.
const DRAYANO_DOCS = {
  "renegade-platinum": "renegade-platinum-trainers.txt",
  "sacred-gold": "sgss-trainers.txt", "storm-silver": "sgss-trainers.txt",
};
const docIdentifier = (name) => name.toLowerCase().replace(/♀/g, "-f").replace(/♂/g, "-m").replace(/[.'’:]/g, "").trim().replace(/\s+/g, "-");
function drayanoParties(file) {
  const parties = [];
  for (const line of readFileSync(`data-source/hacks/${file}`, "utf8").split(/\r?\n/)) {
    const m = line.match(/^(.+?)\s{2,}(.*\bLv\. ?\d+.*)$/);
    if (!m) continue;
    const mons = [...m[2].matchAll(/([^,]+?) Lv\. ?(\d+)/g)].map(([, name, level]) => ({
      species: speciesName(docIdentifier(name.replace(/\(.*?\)/, ""))),
      level: Number(level),
    }));
    if (mons.length) parties.push({ name: m[1].trim(), mons });
  }
  return parties;
}

// Mistakes the checks above can't fix on their own (several parties would fit), by battle id.
const MANUAL_FIXES = {
  // Gold/Silver have no Eusine: he's new in Crystal
  gold: { remove: ["eusine"] },
  silver: { remove: ["eusine"] },
  // The last rival battle: the Eeveelution is level 53 (pokeyellow's Rival2), not 40
  yellow: { levels: { r7: { Jolteon: 53, Flareon: 53, Vaporeon: 53 } } },
  // Barry's ace is the starter strong against yours: the grass and fire teams have them swapped
  "renegade-platinum": {
    swapAces: { b4: ["Empoleon", "Infernape"], b5: ["Empoleon", "Infernape"], b6: ["Empoleon", "Infernape"] },
  },
};

/** Applies MANUAL_FIXES to one battle's team; returns whether to keep the battle */
function manualFix(datasetId, battleId, team) {
  const fixes = MANUAL_FIXES[datasetId];
  if (!fixes) return true;
  if (fixes.remove?.includes(battleId)) return false;
  for (const m of team) {
    const level = fixes.levels?.[battleId]?.[m.species];
    if (level) m.level = level;
  }
  const swap = fixes.swapAces?.[battleId];
  if (swap) {
    for (const m of team) {
      const i = swap.indexOf(m.species);
      if (i >= 0 && m.ifStarter !== "water") Object.assign(m, { species: swap[1 - i], moves: undefined, item: undefined, ability: undefined });
    }
  }
  return true;
}

// The source files every special trainer under "rival". Only the region's actual rivals keep
// that; Team Plasma's leaders are villains, and everyone else (Wally, Steven, Red, the Subway
// Bosses...) is a boss fight.
const RIVALS = {
  kanto: /^(Blue|Gary|Rival)\b/,
  johto: /^(Silver|Rival)\b/,
  hoenn: /^(May|Brendan|Rival)\b/,
  sinnoh: /^(Barry|Rival)\b/,
  unova: /^(Cheren|Bianca)$/, // Black/White
  borrius: /^Rival\b/, // Unbound
  kalos: /^(Serena|Calem)$/, // Shauna, Tierno and Trevor are friends, not the rival
  alola: /^(Hau|Gladion)$/,
  paldea: /^Nemona$/, // Arven and Penny are friends you battle once
  tunod: /^(Chelle|Percy|Cato|Tye)$/, // Glazed
};
// In Black 2/White 2 Cheren is a Gym Leader and Bianca the professor's assistant.
const B2W2_RIVALS = /^Hugh\b/;
const B2W2_GAMES = ["black2", "white2", "blaze-black-2-redux", "volt-white-2-redux"];
const VILLAINS = /^(N|Colress|Ghetsis)$/;

/** Scarlet/Violet's names that nuzlocke.app gives differently: "Klawf" → "Titan Klawf", "Clive" → "Clavell" */
const PALDEA_NAME = (battle, name) => (battle.group === "titan" ? `Titan ${name}` : battle.value === "clive" ? "Clavell" : undefined);

/** gym-leader / rival / evil-team / elite-four / mini-boss, with the Champion split out. */
function kindOf(battle, name, datasetId, region) {
  if (battle.group === "elite-four" && (/^c\d*(_[nc])?$/.test(battle.value) || /^Champion\b/.test(name))) return "champion";
  // Scarlet/Violet: Geeta is the Top Champion; the Titans are giant Pokémon; Clavell is the
  // academy's director, battled after the League.
  if (region === "paldea" && battle.value === "ec") return "champion";
  if (region === "tunod" && /^ch\d+$/.test(battle.value)) return "champion"; // Glazed's three Champions
  if (battle.group === "elite-four" && battle.value === "ch") return "champion"; // Blazing Emerald's Wallace
  if (battle.group === "titan" || (region === "paldea" && name === "Clavell")) return "mini-boss";
  if (battle.group === "rival") {
    const rivals = B2W2_GAMES.includes(datasetId) ? B2W2_RIVALS : RIVALS[region];
    if (rivals?.test(name)) return "rival";
    return VILLAINS.test(name) ? "evil-team" : "mini-boss";
  }
  return battle.group || "mini-boss";
}

// Games covered by the pret decompilations (see decomp-trainers.mjs), by Pokédex id.
const DECOMP_GAMES = {
  gold: "gold-silver", silver: "gold-silver", crystal: "crystal",
  ruby: "ruby-sapphire", sapphire: "ruby-sapphire", emerald: "emerald",
  firered: "firered-leafgreen", leafgreen: "firered-leafgreen",
  diamond: "diamond-pearl", pearl: "diamond-pearl", platinum: "platinum",
  heartgold: "heartgold-soulsilver", soulsilver: "heartgold-soulsilver",
};
// Playing as Brendan, your rival is May, and the other way round (src/data/characters.ts).
const HOENN_RIVAL_GAMES = ["ruby", "sapphire", "emerald"];
const HOENN_RIVALS = { brendan: "May", may: "Brendan" };
// Hacks whose data has a separate battle against each (see onlyAs in src/data/milestones.ts).
// Sword/Shield's Isle of Armor (Klara, Avery, Mustard) and Crown Tundra (Peony) battles: the
// encounter data is the base game's, without the DLC's areas.
const SWSH_DLC = /^(kl\d|av\d|mustard\d|p|p2)$/;
const DLC_BATTLES = { sword: SWSH_DLC, shield: SWSH_DLC };
const HOENN_PAIRED_RIVALS = ["inclement-emerald", "emerald-kaizo"];
// Hacks whose data names the rival just "Rival" (like Ruby/Sapphire), or always "May" (Run & Bun),
// but have no decomp builds.
const HOENN_RIVAL_HACKS = ["rising-ruby", "sinking-sapphire", "omegaruby", "alphasapphire", "run-and-bun"];
const RIVAL_OF = { May: "brendan", Brendan: "may" };
// X and Y: playing as Calem, your rival is Serena, and the other way round. Same teams;
// nuzlocke.app's data calls the rival Serena.
const KALOS_GAMES = ["x", "y"];
const KALOS_RIVALS = { calem: "Serena", serena: "Calem" };
const speciesList = JSON.parse(readFileSync("src/data/species.json", "utf8"));
const decompCache = {};
function decompIndex(dexId) {
  if (decompCache[dexId]) return decompCache[dexId];
  const dex = JSON.parse(readFileSync(`src/data/dex/${dexId}.json`, "utf8"));
  const all = decompTrainers(dexId, speciesList, dex) ?? [];
  // Every trainer with a given party; the same party can belong to several trainers.
  const exact = new Map(), sorted = new Map();
  for (const trainer of all) {
    for (const [map, key] of [[exact, signature(trainer.mons)], [sorted, signature(trainer.mons, true)]]) {
      map.set(key, [...(map.get(key) ?? []), trainer]);
    }
  }
  return (decompCache[dexId] = { exact, sorted, all });
}
/**
 * When the teams don't match exactly (a typo in one source, or a double battle like "Maxie &
 * Tabitha" listed as one team), the trainer sharing the most Pokémon (same species and level):
 * at least two, and either more than half of `members` or that trainer's whole party, with no
 * other trainer doing as well.
 */
function closestTrainer(members, all, battleName) {
  const overlap = (trainer) => {
    const remaining = trainer.mons.map((m) => `${m.species}:${m.level}`);
    let count = 0;
    for (const member of members) {
      const index = remaining.indexOf(`${member.species}:${member.level}`);
      if (index >= 0) remaining.splice(index, 1), count++;
    }
    return count;
  };
  const scored = all.map((trainer) => [overlap(trainer), trainer]).sort((a, b) => b[0] - a[0]);
  const top = scored.filter(([score]) => score === scored[0]?.[0]);
  if (!top.length || top[0][0] < 2) return undefined;
  if (!(top[0][0] * 2 > members.length || top[0][0] === top[0][1].mons.length)) return undefined;
  return pickTrainer(top.map(([, t]) => t), battleName);
}

/**
 * One trainer out of several with the same party. Their builds can differ: Emerald's rival is
 * May or Brendan depending on the player, and the game's maths uses the trainer's name. So
 * prefer the trainer named in the battle, and give up rather than guess when that's unclear.
 */
function pickTrainer(candidates, battleName) {
  if (!candidates?.length) return undefined;
  const same = (list) => list.every((t) => JSON.stringify(t.mons) === JSON.stringify(list[0].mons));
  if (same(candidates)) return candidates[0];
  const named = candidates.filter((t) => battleName.toLowerCase().includes(t.name.toLowerCase()));
  return named.length && same(named) ? named[0] : undefined;
}

/** "Geodude:12,Nosepass:15", sorted when the order might differ between sources */
function signature(mons, sort = false) {
  const parts = mons.map((m) => `${m.species}:${m.level}`);
  return (sort ? parts.sort() : parts).join(",");
}

/**
 * Adds each Pokémon's exact build from the decompilation. Rivals have one team per starter,
 * and the same Pokémon can differ between them (the game's maths includes the trainer id), so
 * Pokémon shared by every variant get an entry in `builds`, keyed by starter ("grass").
 * `character` is for Ruby/Sapphire/Emerald, whose rival is May or Brendan depending on who you
 * play as: their teams are the same but the game's maths uses the rival's name, so every build
 * is stored under "brendan/grass" and so on.
 */
function addDecompBuilds(team, dexId, battleName, stats, character) {
  const { exact, sorted, all } = decompIndex(dexId);
  const variants = team.some((m) => m.ifStarter) ? ["grass", "fire", "water"] : [null];
  for (const variant of variants) {
    const members = team.filter((m) => !m.ifStarter || m.ifStarter === variant);
    // Match whole parties first; then, for double battles, each trainer's party in turn.
    let unmatched = members;
    // Same Pokémon in another order (May's and Brendan's teams) still counts as a twin.
    const unambiguous = (t) => {
      const chosen = pickTrainer(sorted.get(signature(t.mons, true)), battleName);
      return chosen === t || JSON.stringify(chosen?.mons) === JSON.stringify(t.mons);
    };
    // Exact order first, then any order, then the closest party; the first that isn't ambiguous.
    let trainer = [
      () => pickTrainer(exact.get(signature(members)), battleName),
      () => pickTrainer(sorted.get(signature(members, true)), battleName),
      () => closestTrainer(members, all, battleName),
    ]
      .map((find) => find())
      .find((t) => t && unambiguous(t));
    while (trainer && unmatched.length) {
      const remaining = [...trainer.mons];
      unmatched = unmatched.filter((member) => {
        const index = remaining.findIndex((m) => m.species === member.species && m.level === member.level);
        if (index < 0) return true;
        const { species, level, ...build } = remaining.splice(index, 1)[0];
        for (const key of Object.keys(build)) if (build[key] === undefined) delete build[key];
        if (character || (variant && !member.ifStarter)) {
          (member.builds ??= {})[[character, variant].filter(Boolean).join("/")] = build;
        } else Object.assign(member, build);
        stats.matched++;
        return false;
      });
      trainer = unmatched.length >= 2 ? closestTrainer(unmatched, all, battleName) : undefined;
      if (trainer && !unambiguous(trainer)) trainer = undefined;
    }
    stats.missed += unmatched.length;
  }
}

// ---------- Redux's difficulty modes ----------
// Drayano's trainer doc: Easy and Normal share teams, Easy's levels lowered by the same amount
// Challenge raises them; Challenge gives important trainers their own team (nuzlocke.app has
// those as "<battle>_c" next to Normal's "<battle>_n"), and raises the rest's levels. How much
// is noted per area: " - Levels -2 on Easy mode, +2 on Challenge mode."
const REDUX_GAMES = ["blaze-black-2-redux", "volt-white-2-redux"];
const normName = (name) => name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");

/** The doc's trainers: their area's level shift (null when it doesn't say), mode and party. */
function reduxDocTrainers() {
  const lines = readFileSync("data-source/hacks/bbvw2-trainers.txt", "utf8").split(/\r?\n/);
  const trainers = [];
  let shift = null, current = null;
  lines.forEach((line, i) => {
    // An area starts with its name over "+++". Its parts ("~~~ Cheren's Gym ~~~") keep its
    // shift unless they give their own.
    if (/^\+\+\+/.test(lines[i + 1] ?? "")) shift = current = null;
    const levels = line.match(/Levels -(\d+) on Easy mode, \+\1 on Challenge mode/);
    if (levels) shift = Number(levels[1]);
    else if (/No level shift based on difficulty/.test(line)) shift = 0;
    if (/^[●○]/.test(line)) {
      current = { header: line, shift, challenge: /\[Challenge/i.test(line), mons: [], levels: [] };
      trainers.push(current);
      return;
    }
    const mon = line.match(/^(.+?) \[.*?\], lv\.\s*(\d+)/);
    // A trainer's Pokémon can come after notes and blank lines: it lasts until the next one.
    if (mon && current) current.mons.push(`${normName(mon[1])}:${mon[2]}`), current.levels.push(Number(mon[2]));
  });
  return trainers.filter((t) => t.mons.length && !t.challenge);
}

/**
 * The level shift of the doc trainer whose party best matches a Normal Mode team; failing
 * that (a Pokémon nuzlocke.app names differently), the one with the battle's name and top level.
 */
function reduxShift(team, docTrainers, battleName) {
  const wanted = team.map((m) => `${normName(m.species)}:${m.level}`);
  let best = null, bestScore = 0;
  for (const trainer of docTrainers) {
    const score = trainer.mons.filter((m) => wanted.includes(m)).length;
    if (score > bestScore) [best, bestScore] = [trainer, score];
  }
  const enough = best && (bestScore >= 2 || (bestScore === 1 && best.mons.length === 1 && wanted.length === 1));
  if (enough) return best.shift;
  const ace = Math.max(...team.map((m) => m.level));
  const named = docTrainers.filter((t) => t.header.toUpperCase().includes(battleName.toUpperCase()) && Math.max(...t.levels) === ace);
  return named.length === 1 ? named[0].shift : null;
}

/**
 * Redux's Easy and Challenge milestones, from Normal's. Where the doc doesn't say a battle's
 * shift, it's taken from the battle before it (areas only ever raise it).
 */
function reduxModes(milestones, trainers, teamOf) {
  const docTrainers = reduxDocTrainers();
  let previous = 0;
  const guessed = [];
  const shifts = milestones.map((m) => {
    const shift = reduxShift(m.team, docTrainers, m.name);
    if (shift === null) guessed.push(m.id);
    return (previous = shift ?? previous);
  });
  const withLevels = (m, team) => ({ ...m, team, aceLevel: Math.max(0, ...team.map((p) => p.level)) });
  const moved = (team, by) => team.map((p) => (p.level > 0 ? { ...p, level: Math.max(1, p.level + by) } : p));
  let ownTeams = 0;
  const challenge = milestones.map((m, i) => {
    const own = m.id.endsWith("_n") && trainers[m.id.replace(/_n$/, "_c")];
    if (own) ownTeams++;
    return withLevels(m, own ? teamOf(own) : moved(m.team, shifts[i]));
  });
  const easy = milestones.map((m, i) => withLevels(m, moved(m.team, -shifts[i])));
  console.log(`  Redux modes: ${ownTeams} Challenge Mode teams, level shifts for ${milestones.length - guessed.length}/${milestones.length} battles from the docs (the rest, from the battle before: ${guessed.join(", ")})`);
  return { easy, challenge };
}

mkdirSync(OUT, { recursive: true });
let rpMatched = 0, rpMissed = 0;
// ---------- Unbound's difficulty modes ----------
// The community Trainers Doc has every boss's team on Difficult, Expert and Insane (see
// unbound-bosses.mjs). nuzlocke.app's teams are Vanilla's, which stays the main file.
const UNBOUND_STATS = {
  ivs: [31, 31],
  natures: "set",
  note: "From the community's Pokémon Unbound Trainers Doc (2.1.1.1): natures, EVs and levels at the level cap. IVs are 31, except 0 for Pokémon with no EVs and a Hardy nature (the game's default spread); the doc's notes on the few exceptions aren't included.",
};

function unboundModeFiles(milestones) {
  const speciesNames = Object.keys(readJson("src/data/dex/unbound.json").species).sort((a, b) => b.length - a.length);
  for (const mode of UNBOUND_MODES) {
    const unknown = new Set();
    const bosses = matchBosses(milestones, unboundBosses(mode, speciesNames, unknown));
    const missing = [];
    const modeMilestones = milestones.map((m, i) => {
      const team = bosses[i]?.team;
      if (!team?.length) {
        missing.push(m.id);
        return m;
      }
      const withIvs = team.map((p) => (!p.evs && p.nature === "Hardy" ? { ...p, ivs: 0 } : p));
      return { ...m, team: withIvs, aceLevel: Math.max(0, ...withIvs.map((p) => p.level)) };
    });
    const file = { source: "Pokémon Unbound Trainers Doc", trainerStats: UNBOUND_STATS, milestones: modeMilestones };
    writeFileSync(`${OUT}unbound.${mode}.json`, JSON.stringify(file) + "\n");
    console.log(`unbound.${mode}.json: ${milestones.length - missing.length}/${milestones.length} teams from the Trainers Doc`
      + (missing.length ? ` (Vanilla's kept for ${missing.join(", ")})` : "") + (unknown.size ? `; unknown species: ${[...unknown].join(", ")}` : ""));
  }
}

for (const [datasetId, gameKey] of Object.entries(DATASETS)) {
  const leagueKey = games[gameKey].lid ?? gameKey;
  const trainers = league[leagueKey];
  const decompStats = { matched: 0, missed: 0 };
  // Where each battle falls among the game's encounter areas, for the roadmap.
  const { areas } = JSON.parse(readFileSync(`src/data/encounters/${datasetId}.json`, "utf8"));
  const placement = placeMilestones(areas, routes[gameKey]);
  /** A trainer's team from nuzlocke.app's data */
  const teamOf = (trainer) =>
    (trainer.pokemon ?? []).map((p) => {
        // Some hacks scale trainers to the player's team: "-3" means 3 below your highest level.
        const relative = /^[+-]\d+$/.test(p.level);
        const member = { species: speciesName(p.name), level: relative ? 0 : Number(p.level) };
        // "ponyta-galar" → Ponyta, Galarian form
        const regional = regionalForm(p.name);
        if (regional) member.form = regional.replace(/ form$/, "");
        if (relative) member.relativeLevel = Number(p.level);
        if (p.held) member.item = title(typeof p.held === "string" ? p.held : p.held.name ?? "");
        if (p.ability) member.ability = abilityNames[p.ability] ?? title(p.ability);
        if (p.moves?.length) member.moves = p.moves.map((m) => moveNames[m] ?? title(m));
        if (p.tera) member.tera = p.tera;
        if (datasetId === "renegade-platinum") {
          const details = rpDetails.get(memberKey(member.species.toLowerCase(), p.level, member.moves ?? []));
          if (details?.nature) member.nature = details.nature;
          if (details?.ivs !== undefined) member.ivs = details.ivs;
          if (details) rpMatched++;
          else rpMissed++;
        }
        // Rival teams depend on your starter: "grass" means "if you picked the grass starter".
        if (["grass", "fire", "water"].includes(p.starter)) member.ifStarter = p.starter;
        return member;
      });
  const rnbParties = datasetId === "run-and-bun" ? runAndBunParties(Object.keys(readJson("src/data/dex/unbound.json").species)) : null;
  // The source to check nuzlocke.app's teams against, if there's one
  const checkParties = DECOMP_GAMES[datasetId] ? decompIndex(DECOMP_GAMES[datasetId]).all
    : DRAYANO_DOCS[datasetId] ? drayanoParties(DRAYANO_DOCS[datasetId]) : null;
  const corrections = [], unchecked = [];
  const milestones = routes[gameKey]
    .filter((entry) => entry.type !== "route")
    .filter((battle) => !DLC_BATTLES[datasetId]?.test(battle.value))
    .filter((battle) => manualFix(datasetId, battle.value, []))
    .map((battle) => {
      const trainer = trainers[battle.value];
      const team = (datasetId === "run-and-bun" && runAndBunTeam(battle.value, rnbParties)) || teamOf(trainer);
      manualFix(datasetId, battle.value, team);
      if (checkParties) {
        const { changes, unfixed } = correctTeam(team, checkParties);
        for (const c of changes) corrections.push(`${battle.value}${c.variant ? ` (${c.variant})` : ""}: ${c.before} → ${c.after}`);
        for (const u of unfixed) unchecked.push(`${battle.value}${u.variant ? ` (${u.variant})` : ""}: ${u.team.map((m) => `${m.species} ${m.level}`).join(", ")}`);
      }
      const battleName = (datasetId === "run-and-bun" && RUN_AND_BUN_NAMES[battle.value]) || PALDEA_NAME(battle, trainer.name) || trainer.name || battle.boss || "";
      const kind = kindOf(battle, battleName, datasetId, games[gameKey].region);
      // Hoenn's rival depends on the player character (see addDecompBuilds).
      const hoennRival = HOENN_RIVAL_GAMES.includes(datasetId) && kind === "rival" && /^(Rival|May|Brendan)$/.test(battleName);
      if (hoennRival) {
        for (const [character, rival] of Object.entries(HOENN_RIVALS)) {
          addDecompBuilds(team, DECOMP_GAMES[datasetId], rival, decompStats, character);
        }
      } else if (DECOMP_GAMES[datasetId]) {
        addDecompBuilds(team, DECOMP_GAMES[datasetId], battleName, decompStats);
      }
      // Named and drawn as May or Brendan, depending on who the player is.
      const namedByCharacter = hoennRival || (HOENN_RIVAL_HACKS.includes(datasetId) && kind === "rival" && /^(Rival|May)$/.test(battleName));
      const kalosRival = KALOS_GAMES.includes(datasetId) && kind === "rival";
      const rivalByCharacter = namedByCharacter ? HOENN_RIVALS : kalosRival ? KALOS_RIVALS : null;
      // Some Hoenn hacks list both rivals with their own teams: you only meet the one who isn't you.
      const onlyAs = kind === "rival" && !hoennRival && HOENN_PAIRED_RIVALS.includes(datasetId) && RIVAL_OF[battleName];
      return {
        id: battle.value,
        name: battleName,
        ...(onlyAs && { onlyAs }),
        // The rival's name for each player character, where it depends on it
        ...(rivalByCharacter && { nameAs: rivalByCharacter }),
        // Showdown trainer sprite names, in this game's style (and per player character)
        sprites: trainerSprites(battleName, datasetId),
        ...(rivalByCharacter && {
          spritesAs: Object.fromEntries(Object.entries(rivalByCharacter).map(([c, rival]) => [c, trainerSprites(rival, datasetId)])),
        }),
        kind,
        location: battle.name,
        // The encounter area it comes after on the roadmap (null: before the first one)
        afterArea: placement[battle.value],
        type: trainer.speciality || undefined,
        aceLevel: Math.max(0, ...team.map((m) => m.level)),
        team,
      };
    });
  writeFileSync(`${OUT}${datasetId}.json`, JSON.stringify({ source: "nuzlocke.app", trainerStats: TRAINER_STATS[datasetId] ?? VANILLA, milestones }) + "\n");
  if (REDUX_GAMES.includes(datasetId)) {
    for (const [mode, modeMilestones] of Object.entries(reduxModes(milestones, trainers, teamOf))) {
      const file = { source: "nuzlocke.app + Drayano's Redux docs", trainerStats: TRAINER_STATS[datasetId], milestones: modeMilestones };
      writeFileSync(`${OUT}${datasetId}.${mode}.json`, JSON.stringify(file) + "\n");
    }
  }
  if (datasetId === "unbound" && haveUnboundDocs()) unboundModeFiles(milestones);
  const decompNote = DECOMP_GAMES[datasetId] ? ` (exact builds for ${decompStats.matched} Pokémon, ${decompStats.missed} not found)` : "";
  console.log(`${datasetId}.json: ${milestones.length} milestones${decompNote}`);
  if (process.env.VERBOSE) {
    for (const c of corrections) console.log(`  corrected ${c}`);
    for (const u of unchecked) console.log(`  not in the source ${u}`);
  } else if (corrections.length || unchecked.length) {
    console.log(`  ${corrections.length} teams corrected, ${unchecked.length} not found in the source (VERBOSE=1 lists them)`);
  }
}
console.log(`Renegade Platinum natures matched for ${rpMatched} Pokémon, not found for ${rpMissed}`);
if (unknown.size) console.log(`\nUnrecognised species identifiers: ${[...unknown].join(", ")}`);
