// Run & Bun's boss teams, from dekzeh's own damage calc (github.com/dekzeh/calc, MIT):
// src/js/data/sets/gen8.js has every trainer's Pokémon with level, nature, ability, item, moves
// and any IVs other than 31. nuzlocke.app has the same teams but loses the forms (Megas,
// regional forms) and has no natures, and it skips some battles; build-milestones.mjs uses
// these teams in their place, and adds the missing battles (RUN_AND_BUN_ADDED).
//
//   data-source/hacks/run-and-bun/gen8.js   (git-ignored; see CREDITS.md)
//
// The file is JavaScript; it's read as text and parsed as JSON, never run.

import { existsSync, readFileSync } from "node:fs";

const FILE = "data-source/hacks/run-and-bun/gen8.js";

// Our battle id → the calc's trainer names (two for a double battle). Rivals have a team per
// starter, named after the rival's ace: you get Sceptile's team if you picked Mudkip, and so on.
const RIVAL = (place) => ({ water: `Trainer Rival ${place} Sceptile`, grass: `Trainer Rival ${place} Blaziken`, fire: `Trainer Rival ${place} Swampert` });
export const RUN_AND_BUN_TRAINERS = {
  aq1: ["Team Aqua Grunt Petalburg Woods"],
  aq2: ["Team Aqua Grunt Museum #1"],
  aq3: ["Team Aqua Grunt Museum #2"],
  1: ["Leader Brawly"],
  2: ["Leader Roxanne"],
  mb1: ["Trainer Chelle Daycare"],
  3: ["Leader Wattson"],
  r1: RIVAL("Cycling Road"),
  4: ["Leader Norman"],
  mb2: ["Winstrate Vito Fallarbor"],
  tb1: ["Magma Admin Tabitha Mt Chimney"],
  mg1: ["Magma Leader Maxie Mt Chimney"],
  5: ["Leader Flannery"],
  aq4: ["Aqua Admin Shelly Weather Institute"],
  r2: RIVAL("Bridge"),
  6: ["Leader Winona"],
  r3: RIVAL("Lilycove"),
  aq5: ["Aqua Leader Archie Mt Pyre"],
  mb4: ["Trainer Chelle Mt Pyre"],
  tb2: ["Magma Admin Tabitha Magma Hideout"],
  mg2: ["Magma Leader Maxie Magma Hideout"],
  aq6: ["Aqua Admin Matt Aqua Hideout"],
  7: ["Leader Tate", "Leader Liza"],
  ct1: ["Magma Admin Courtney Space center"],
  // With Steven as your partner
  mg3: ["Magma Leader Maxie Space Center", "Magma Admin Tabitha Space Center"],
  sh2: ["Aqua Admin ShellySeafloorCavern"],
  aq7: ["Aqua Leader Archie Seafloor Cavern"],
  8: ["Leader Juan"],
  w1: ["Trainer Wally VR"],
  mb3: ["Winstrate Vito VR"],
  e1: ["Elite Four Sidney"], ed1: ["Elite Four SidneyDouble"],
  e2: ["Elite Four Phoebe"], ed2: ["Elite Four PhoebeDouble"],
  e3: ["Elite Four Glacia"], ed3: ["Elite Four GlaciaDouble"],
  e4: ["Elite Four Drake"], ed4: ["Elite Four DrakeDouble"],
  ec: ["Champion Wallace"],
};

// Battles nuzlocke.app leaves out: [new id, name, location, kind group, the battle it comes before]
export const RUN_AND_BUN_ADDED = [
  ["tb1", "Admin Tabitha", "Mt. Chimney", "evil-team", "mg1"],
  ["mb4", "Chelle", "Mt. Pyre", "mini-boss", "mg2"],
  ["tb2", "Admin Tabitha", "Team Magma Hideout", "evil-team", "mg2"],
  ["ct1", "Admin Courtney", "Mossdeep Space Center", "evil-team", "mg3"],
  ["sh2", "Admin Shelly", "Seafloor Cavern", "evil-team", "aq7"],
];
// Battles whose name changes with the calc's teams
export const RUN_AND_BUN_NAMES = { mg3: "Maxie & Tabitha" };

// The calc's form suffixes → how NuzDiary names the form
const FORM_NAMES = { Ice: "Ice Rider", Mega: "Mega", "Mega-X": "Mega X", "Mega-Y": "Mega Y", Alola: "Alolan", Galar: "Galarian", Hisui: "Hisuian", Primal: "Primal", "Rapid-Strike": "Rapid Strike" };
const STAT_KEYS = ["hp", "at", "df", "sa", "sd", "sp"];

/** The calc's trainer name → its party, as TeamMembers (see src/data/milestones.ts); null without the file */
export function runAndBunParties(speciesNames) {
  if (!existsSync(FILE)) return null;
  const text = readFileSync(FILE, "utf8");
  // An object literal with trailing commas and a few stray backslashes (King\s Shield)
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1).replace(/,\s*([}\]])/g, "$1").replace(/\\(?!["\\/bfnrtu])/g, "'");
  const sets = JSON.parse(json);
  // Longest first, so "Porygon-Z" wins over "Porygon"
  const bases = [...speciesNames].sort((a, b) => b.length - a.length);
  const plain = (s) => s.replace(/[’']/g, "'");
  const trainers = new Map();
  for (const [calcName, byTrainer] of Object.entries(sets)) {
    const base = bases.find((b) => plain(calcName) === plain(b) || plain(calcName).startsWith(plain(b) + "-"));
    if (!base) throw new Error(`Run & Bun: unknown species ${calcName}`);
    const suffix = calcName.slice(base.length + 1);
    for (const [trainer, set] of Object.entries(byTrainer)) {
      const ivs = STAT_KEYS.map((k) => set.ivs?.[k] ?? 31);
      const member = {
        species: base,
        ...(suffix && { form: FORM_NAMES[suffix] ?? suffix.replace(/-/g, " ") }),
        level: set.level,
        item: set.item || undefined,
        ability: set.ability,
        moves: set.moves,
        nature: set.nature,
        ...(ivs.some((iv) => iv !== 31) && { ivs }),
        index: set.index,
      };
      if (!trainers.has(trainer)) trainers.set(trainer, []);
      trainers.get(trainer).push(member);
    }
  }
  for (const mons of trainers.values()) {
    mons.sort((a, b) => a.index - b.index);
    for (const m of mons) delete m.index;
  }
  return trainers;
}

/** A battle's team from the calc, or null when it has none there */
export function runAndBunTeam(battleId, parties) {
  const names = RUN_AND_BUN_TRAINERS[battleId];
  if (!names || !parties) return null;
  const missing = Object.values(names).filter((n) => !parties.has(n));
  if (missing.length) throw new Error(`Run & Bun: no ${missing.join(", ")} in the calc`);
  if (Array.isArray(names)) return names.flatMap((n) => parties.get(n));
  // A team per starter: Pokémon the same in all three are listed once
  const variants = Object.entries(names).map(([ifStarter, n]) => [ifStarter, parties.get(n)]);
  const same = (m) => JSON.stringify(m);
  const inAll = (m) => variants.every(([, mons]) => mons.some((o) => same(o) === same(m)));
  const shared = variants[0][1].filter(inAll);
  return [...shared, ...variants.flatMap(([ifStarter, mons]) => mons.filter((m) => !inAll(m)).map((m) => ({ ...m, ifStarter })))];
}
