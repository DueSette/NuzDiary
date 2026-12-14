// Opening KinglerChamp's VanillaNuzlockeCalc (https://www.kinglercalc.com, a fork of Showdown's
// damage calc with every trainer of the official games) on a trainer, with the run's team.
//
// Its page reads three URL parameters (js/shared_controls.js and js/index_randoms_controls.js):
// - gen and game: the generation and game, game being the number of its game button;
// - trainer: one of the trainer's Pokémon, as the calc names it: "Species (Set name)", e.g.
//   "Onix (Brock | Pewter Gym | Red/Blue )". An unknown name is ignored;
// - import: a Showdown team paste, base64-encoded, put in the import box (the player presses Import).
// NuzDiary doesn't know the calc's set names, so it reads the game's trainer file from the calc
// when the button is clicked and finds the trainer by its team: the same species, then the same
// levels, then the name and place.

import moveNames from "./data/moveNames.json" with { type: "json" };
import type { CalcTrainer } from "./inclementCalc";
import type { SaveData, SavePokemon } from "./saves/types";
import type { Run } from "./types";

export const KINGLER_CALC_URL = "https://www.kinglercalc.com/";

interface KinglerGame {
  gen: number;
  /** The calc's game number */
  game: number;
  /** Its trainer file, under js/data/sets/games/ */
  file: string;
}

/** Official games (NuzDiary game ids) the calc has trainers for */
export const KINGLER_GAMES: Record<string, KinglerGame> = {
  red: { gen: 1, game: 1, file: "Gen1/RedBlue.js" },
  blue: { gen: 1, game: 1, file: "Gen1/RedBlue.js" },
  yellow: { gen: 1, game: 2, file: "Gen1/Yellow.js" },
  gold: { gen: 2, game: 3, file: "Gen2/GS.js" },
  silver: { gen: 2, game: 3, file: "Gen2/GS.js" },
  crystal: { gen: 2, game: 4, file: "Gen2/Crystal.js" },
  ruby: { gen: 3, game: 5, file: "Gen3/RS.js" },
  sapphire: { gen: 3, game: 5, file: "Gen3/RS.js" },
  emerald: { gen: 3, game: 11, file: "Gen3/Emerald.js" },
  firered: { gen: 3, game: 17, file: "Gen3/FRLG.js" },
  leafgreen: { gen: 3, game: 17, file: "Gen3/FRLG.js" },
  diamond: { gen: 4, game: 23, file: "Gen4/DP.js" },
  pearl: { gen: 4, game: 23, file: "Gen4/DP.js" },
  platinum: { gen: 4, game: 24, file: "Gen4/Plat.js" },
  heartgold: { gen: 4, game: 25, file: "Gen4/HGSS.js" },
  soulsilver: { gen: 4, game: 25, file: "Gen4/HGSS.js" },
  black: { gen: 5, game: 26, file: "Gen5/BW.js" },
  white: { gen: 5, game: 26, file: "Gen5/BW.js" },
  black2: { gen: 5, game: 27, file: "Gen5/B2W2.js" },
  white2: { gen: 5, game: 27, file: "Gen5/B2W2.js" },
  x: { gen: 6, game: 29, file: "Gen6/XY.js" },
  y: { gen: 6, game: 29, file: "Gen6/XY.js" },
  omegaruby: { gen: 6, game: 30, file: "Gen6/ORAS.js" },
  alphasapphire: { gen: 6, game: 30, file: "Gen6/ORAS.js" },
  sun: { gen: 7, game: 31, file: "Gen7/SM.js" },
  moon: { gen: 7, game: 31, file: "Gen7/SM.js" },
  ultrasun: { gen: 7, game: 32, file: "Gen7/USUM.js" },
  ultramoon: { gen: 7, game: 32, file: "Gen7/USUM.js" },
};

/** The calc's game for a run, or undefined (ROM hacks use other calcs) */
export const kinglerGameFor = (run: Run) => (run.hackId ? undefined : KINGLER_GAMES[run.gameId]);

/** One trainer in the calc's file: its team and the set id to select */
export interface KinglerTrainer {
  /** The set name without the "(2)" the calc adds to tell a team's duplicate species apart */
  name: string;
  /** What the trainer parameter takes for its first Pokémon */
  id: string;
  mons: { species: string; level: number }[];
}

/**
 * The trainers in one of the calc's files: `var CUSTOMSETDEX_X = { Species: { "Set name": {level, ...} } }`.
 * Read as JSON (after dropping trailing commas), never run.
 */
export function readKinglerTrainers(fileText: string): KinglerTrainer[] {
  // JavaScript allows a comma before "]" or "}", JSON doesn't
  const json = fileText.slice(fileText.indexOf("{"), fileText.lastIndexOf("}") + 1).replace(/,(\s*[\]}])/g, "$1");
  const sets = JSON.parse(json) as Record<
    string,
    Record<string, { level?: number }>
  >;
  const trainers = new Map<string, KinglerTrainer>();
  for (const [species, bySet] of Object.entries(sets)) {
    for (const [setName, set] of Object.entries(bySet)) {
      const name = setName.replace(/\s*\(\d+\)\s*$/, "").trim();
      let trainer = trainers.get(name);
      if (!trainer) trainers.set(name, (trainer = { name, id: `${species} (${setName})`, mons: [] }));
      trainer.mons.push({ species, level: set.level ?? 0 });
    }
  }
  return [...trainers.values()];
}

/** Letters and digits only, lower case: "Nidoran♀" and "Nidoran-F" both give "nidoranf" */
const simple = (text: string) =>
  text.normalize("NFD").replace(/♀/g, "f").replace(/♂/g, "m").toLowerCase().replace(/[^a-z0-9]/g, "");

const words = (text: string) => new Set(text.toLowerCase().replace(/route\s*/g, "r").split(/[^a-z0-9]+/).filter(Boolean));

/** Form names a calc may add to a species, e.g. "Raichu-Alola", "Lycanroc-Midnight" */
const FORM_WORDS = new Set(["alola", "alolan", "galar", "galarian", "midday", "midnight", "dusk", "f", "m", "female", "male"]);

/** The same species, allowing a form name on one side only: "Raichu" and "Raichu-Alola", not "Mew" and "Mewtwo" */
function sameSpecies(a: string, b: string): boolean {
  const [x, y] = [simple(a), simple(b)];
  if (x === y) return true;
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  return long.startsWith(short) && FORM_WORDS.has(long.slice(short.length));
}

/** How many of `a`'s species are in `b`, each used once */
function overlap(a: string[], b: string[]): number {
  const left = [...b];
  let n = 0;
  for (const species of a) {
    const i = left.findIndex((other) => sameSpecies(species, other));
    if (i >= 0) {
      n++;
      left.splice(i, 1);
    }
  }
  return n;
}

/**
 * The calc's trainer for this fight. First choice: the same team, every species and only those,
 * ties (the same team twice) going to the same levels, then the most words shared with the name
 * and place. Otherwise, a trainer sharing a word of the name ("Hau", "Ilima", "Olivia") with at
 * least half of the team in common, for bosses only: the calc lists a totem without its allies, for instance.
 * Nothing else, so a wrong trainer is never picked just for having a similar team.
 */
export function matchKinglerTrainer(trainers: KinglerTrainer[], wanted: CalcTrainer): KinglerTrainer | undefined {
  const team = (species: string[]) => species.map(simple).sort().join(",");
  const wantedTeam = team(wanted.species);
  const withLevels = (mons: { species: string; level: number }[]) => mons.map((m) => `${simple(m.species)}:${m.level}`).sort().join(",");
  const wantedLevels = wanted.levels && withLevels(wanted.species.map((species, i) => ({ species, level: wanted.levels![i] })));
  const nameWords = words(wanted.name);
  const wantedWords = words(`${wanted.name} ${wanted.location ?? ""}`);
  let best: KinglerTrainer | undefined;
  let bestScore = -1;
  for (const trainer of trainers) {
    const species = trainer.mons.map((m) => m.species);
    const shared = [...words(trainer.name)].filter((word) => wantedWords.has(word)).length;
    let score: number;
    if (team(species) === wantedTeam) {
      score = 10_000 + shared;
      if (wantedLevels && withLevels(trainer.mons) === wantedLevels) score += 1_000;
    } else {
      // Only for bosses: route trainers share class names ("Scientist"), so only their exact team counts
      if (!wanted.kind) continue;
      const sharesName = [...words(trainer.name)].some((word) => nameWords.has(word) && !/^\d+$/.test(word));
      const common = overlap(wanted.species, species);
      if (!sharesName || common * 2 < Math.max(wanted.species.length, species.length)) continue;
      score = common * 10 + shared;
    }
    if (score > bestScore) [best, bestScore] = [trainer, score];
  }
  return best;
}

// ---------- The player's team, as a Showdown paste ----------

/** Showdown's spelling, in plain ASCII (the calc decodes the paste with atob) */
const showdownName = (species: string) =>
  species.replace(/♀/g, "-F").replace(/♂/g, "-M").normalize("NFD").replace(/[^\x20-\x7e]/g, "");

function pasteMon(species: string, level: number | undefined, mon?: SavePokemon, repeat = 1): string {
  const name = showdownName(species);
  // The calc skips a Pokémon with the same name as one it has: number repeats ("Magikarp 2")
  const nickname = mon?.isNicknamed ? showdownName(mon.nickname) : repeat > 1 ? `${name} ${repeat}` : "";
  const lines = [nickname && nickname !== name ? `${nickname} (${name})` : name];
  if (level) lines.push(`Level: ${level}`);
  if (mon?.nature) lines.push(`${mon.nature} Nature`);
  for (const move of mon?.moves ?? []) {
    const moveName = (moveNames as string[])[move - 1];
    if (moveName) lines.push(`- ${moveName}`);
  }
  return lines.join("\n");
}

/**
 * The run's living Pokémon, party first in slot order, then the box (all of them go into the
 * calc's list), with levels, natures and moves from the save when it has them. A Pokémon whose
 * level isn't known gets `fallbackLevel` (the trainer's highest), else the calc would make it 100.
 */
export function teamPaste(run: Run, save?: SaveData, fallbackLevel?: number): string {
  const byPid = new Map<number, SavePokemon>();
  for (const mon of save ? [...save.party, ...save.boxes.flat()] : []) byPid.set(mon.pid, mon);
  const rank = (e: Run["encounters"][number]) => (e.status === "team" ? (e.slot ?? 6) : 7);
  const team = run.encounters
    .filter((e) => e.outcome === "caught" && e.status !== "dead")
    .sort((a, b) => rank(a) - rank(b));
  const seen = new Map<string, number>();
  return team
    .map((e) => {
      const mon = e.pid === undefined ? undefined : byPid.get(e.pid);
      const repeat = (seen.get(e.species) ?? 0) + 1;
      seen.set(e.species, repeat);
      // A save's level is now; the encounter's is when it was caught, so only the save's counts
      return pasteMon(e.species, mon?.level ?? fallbackLevel, mon, repeat);
    })
    .join("\n\n");
}

export interface KinglerLink {
  url: string;
  /** False when the trainer wasn't found in the calc: it opens on the game without them */
  found: boolean;
  /** The run's team went into the calc's import box */
  pasted: boolean;
  /** Some levels weren't known and were set to the trainer's highest */
  guessedLevels: boolean;
}

/** The calc link for a trainer, given the game's trainers read from the calc */
export function kinglerCalcLink(run: Run, game: KinglerGame, trainers: KinglerTrainer[], trainer: CalcTrainer, save?: SaveData): KinglerLink {
  const match = matchKinglerTrainer(trainers, trainer);
  const params = new URLSearchParams({ gen: String(game.gen), game: String(game.game) });
  if (match) params.set("trainer", match.id);
  const levels = (trainer.levels ?? []).filter((level) => level > 0);
  const fallbackLevel = levels.length ? Math.max(...levels) : undefined;
  const paste = teamPaste(run, save, fallbackLevel);
  if (paste) params.set("import", btoa(paste));
  const known = new Set([...(save?.party ?? []), ...(save?.boxes.flat() ?? [])].map((m) => m.pid));
  const guessedLevels = run.encounters.some((e) => e.outcome === "caught" && e.status !== "dead" && !(e.pid !== undefined && known.has(e.pid)));
  return { url: `${KINGLER_CALC_URL}?${params}`, found: !!match, pasted: !!paste, guessedLevels: !!paste && guessedLevels };
}

const trainerFiles = new Map<string, Promise<KinglerTrainer[]>>();

/** The game's trainers, read from the calc once per session */
export function kinglerTrainers(game: KinglerGame): Promise<KinglerTrainer[]> {
  let file = trainerFiles.get(game.file);
  if (!file) {
    file = fetch(`${KINGLER_CALC_URL}js/data/sets/games/${game.file}`)
      .then((response) => {
        if (!response.ok) throw new Error(`The calc's trainer list didn't load (${response.status})`);
        return response.text();
      })
      .then(readKinglerTrainers);
    file.catch(() => trainerFiles.delete(game.file));
    trainerFiles.set(game.file, file);
  }
  return file;
}
