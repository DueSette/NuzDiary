// Picks Pokémon Showdown trainer sprites for each milestone, in the style of the game it's in
// (Showdown names them like "brock-gen1rb", "roxanne-gen3", "cynthia-gen4"). Only the chosen
// names go into src/data/milestones/; the app loads the images from Showdown at runtime.
// The list of available sprites comes from Showdown's sprite folder (see download-data.mjs).

import { readFileSync } from "node:fs";

const available = new Set(readFileSync("data-source/showdown/trainers.txt", "utf8").split("\n").filter(Boolean));

// ROM hacks look like the game they're built on.
const BASE_GAME = {
  "renegade-platinum": "platinum", "sacred-gold": "heartgold", "storm-silver": "soulsilver",
  "blaze-black": "black", "volt-white": "white",
  "blaze-black-2-redux": "black2", "volt-white-2-redux": "white2",
  "inclement-emerald": "emerald", "elite-redux": "emerald", lazarus: "emerald", "run-and-bun": "emerald", "rising-ruby": "omegaruby", "sinking-sapphire": "alphasapphire",
  "radical-red": "firered", "new-generations": "firered", glazed: "emerald", "blazing-emerald": "emerald", unbound: "firered", "emerald-kaizo": "emerald", "platinum-kaizo": "platinum",
};

// Showdown's suffixes for each game's sprite style, best first.
const STYLES = {
  red: ["gen1rb", "gen1"], blue: ["gen1rb", "gen1"], yellow: ["gen1", "gen1rb"],
  gold: ["gen2"], silver: ["gen2"], crystal: ["gen2c", "gen2"],
  ruby: ["gen3rs", "rs", "rse", "gen3"], sapphire: ["gen3rs", "rs", "rse", "gen3"],
  emerald: ["e", "gen3e", "rse", "gen3", "gen3rs"],
  firered: ["gen3frlg", "gen3"], leafgreen: ["gen3frlg", "gen3"],
  diamond: ["gen4dp", "dp", "gen4"], pearl: ["gen4dp", "dp", "gen4"], platinum: ["gen4pt", "pt", "gen4", "gen4dp"],
  heartgold: ["gen4hgss", "hgss", "gen4"], soulsilver: ["gen4hgss", "hgss", "gen4"],
  black: ["gen5bw", "bw", "gen5"], white: ["gen5bw", "bw", "gen5"],
  black2: ["gen5bw2", "bw2", "gen5", "gen5bw"], white2: ["gen5bw2", "bw2", "gen5", "gen5bw"],
  x: ["gen6xy", "gen6"], y: ["gen6xy", "gen6"],
  omegaruby: ["gen6oras", "gen6"], alphasapphire: ["gen6oras", "gen6"],
  sun: ["gen7"], moon: ["gen7"], ultrasun: ["usum", "gen7"], ultramoon: ["usum", "gen7"],
  sword: ["gen8"], shield: ["gen8"], brilliantdiamond: ["gen8", "gen4dp", "dp", "gen4"], shiningpearl: ["gen8", "gen4dp", "dp", "gen4"],
  scarlet: ["s", "gen9", "v"], violet: ["v", "gen9", "s"],
};

const GENERATION = {
  red: 1, blue: 1, yellow: 1, gold: 2, silver: 2, crystal: 2,
  ruby: 3, sapphire: 3, emerald: 3, firered: 3, leafgreen: 3,
  diamond: 4, pearl: 4, platinum: 4, heartgold: 4, soulsilver: 4,
  black: 5, white: 5, black2: 5, white2: 5,
  x: 6, y: 6, omegaruby: 6, alphasapphire: 6, sun: 7, moon: 7, ultrasun: 7, ultramoon: 7,
  sword: 8, shield: 8, brilliantdiamond: 8, shiningpearl: 8, scarlet: 9, violet: 9,
};

// A plain "Grunt" is whichever villain team the game has.
const GRUNTS = {
  red: "rocket", blue: "rocket", yellow: "rocket", firered: "teamrocketgruntm", leafgreen: "teamrocketgruntm",
  gold: "rocketgrunt", silver: "rocketgrunt", crystal: "rocketgrunt", heartgold: "rocketgrunt", soulsilver: "rocketgrunt",
  ruby: "magmagrunt", sapphire: "aquagrunt", emerald: "magmagrunt",
  diamond: "galacticgrunt", pearl: "galacticgrunt", platinum: "galacticgrunt",
  black: "plasmagrunt", white: "plasmagrunt", black2: "plasmagrunt", white2: "plasmagrunt",
  x: "flaregrunt", y: "flaregrunt", omegaruby: "magmagrunt", alphasapphire: "aquagrunt",
  sun: "skullgrunt", moon: "skullgrunt", ultrasun: "skullgrunt", ultramoon: "skullgrunt",
  sword: "yellgrunt", shield: "yellgrunt", brilliantdiamond: "galacticgrunt", shiningpearl: "galacticgrunt",
  scarlet: "stargrunt", violet: "stargrunt",
};

// Names that aren't simply the trainer's name in Showdown (or are misspelt in the data).
const ALIASES = {
  ghestsis: "ghetsis", erica: "erika", jessieandjames: "teamrocket", jessiejames: "teamrocket",
  kimonogirls: "kimonogirl", shadow: "shadowtriad", gary: "blue", prye: "pryce", grunts: "grunt",
};

const slug = (name) => name.toLowerCase().normalize("NFD").replace(/&/g, "and").replace(/[^a-z0-9]/g, "");

/** The best sprite for one trainer name in a game, or undefined. */
function spriteFor(name, game) {
  let base = ALIASES[slug(name)] ?? slug(name);
  if (base === "grunt") base = GRUNTS[game];
  if (!base) return undefined;
  for (const style of STYLES[game] ?? []) if (available.has(`${base}-${style}`)) return `${base}-${style}`;
  if (available.has(base)) return base;
  // Otherwise the newest generation's style that isn't newer than the game.
  const gen = GENERATION[game];
  const older = [...available]
    .filter((s) => s.startsWith(`${base}-gen`) && Number(s.slice(base.length + 4, base.length + 5)) <= gen)
    .sort()
    .reverse();
  return older[0];
}

/** Sprite names for a milestone's trainer(s): one, or more for a double battle; [] when none fit. */
export function trainerSprites(battleName, datasetId) {
  const game = BASE_GAME[datasetId] ?? datasetId;
  const name = battleName
    .replace(/\(.*?\)/g, "") // "Blue (Optional)", "Aaron (Team A)"
    .replace(/^(Executive|Rocket Boss|Castle Valet|Arcade Star|Elder|(?:Aqua |Magma )?(?:Admin|Leader)|Champion|Island Kahuna|Captain|Ultra|\w+ Trainer)\s+/i, "")
    // Alola's trials end with a Totem Pokémon, but they're the captain's: "Lana's trial" → Lana
    .replace(/^(\w+)'s trial$/i, "$1")
    .trim();
  const whole = spriteFor(name, game); // "Tate & Liza" has a sprite of its own
  if (whole) return [whole];
  // "Zinzolin & Grunt", "Chili, Cress or Cilan". A part with no sprite of its own may start with
  // a trainer class ("Gentleman Backlot"), so try that too.
  return name
    .split(/\s*(?:&|,|\bor\b)\s*/i)
    .filter(Boolean)
    .map((part) => spriteFor(part, game) ?? spriteFor(part.split(/\s+/)[0], game))
    .filter(Boolean)
    .slice(0, 3);
}
