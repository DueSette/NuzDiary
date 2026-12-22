// ROM hacks NuzDiary has encounter data for.
//
// To add one:
// 1. Make src/data/encounters/<id>.json from the hack's documentation, in the same format as
//    the official games (see EncounterData in encounterData.ts), with areas in story order.
//    Drayano's hacks are parsed from their docs by scripts/build-hacks.mjs; hacks nuzlocke.app
//    covers are built from its lists by scripts/build-app-hacks.mjs; Emerald Seaglass is read
//    from its PDF by scripts/build-seaglass.mjs.
// 2. Add an entry below, and its Pokédex to scripts/build-hack-stats.mjs. It then shows up in
//    the New Run page's ROM hack list.

import hackStats from "./hack-stats.json";

export interface RomHack {
  /** Also the name of its data file: src/data/encounters/<id>.json */
  id: string;
  name: string;
  /** The official game it's built on, a `Game.id` from games.ts */
  baseGameId: string;
  /** Highest generation of Pokémon it includes, for species suggestions */
  generation: number;
  /** Link to the documentation the data was taken from */
  docsUrl: string;
  author: string;
  /** One line on what sets it apart, for the New Run picker */
  summary: string;
  /**
   * The game it's really built on, when that isn't one NuzDiary has (Rising Ruby is a hack of
   * Omega Ruby, so it's listed under Ruby). Shown in place of the base game's name.
   */
  basedOn?: string;
  /** Its region, when it isn't the base game's (Unbound is set in Borrius) */
  region?: string;
  /** What the data leaves out, for the New Run picker, e.g. "No encounter methods or levels" */
  dataNote?: string;
  /**
   * The Pokémon on its title screen or banner, as a PokéAPI id (forms such as Mega Houndoom
   * have ids above 10000; see data-source/pokeapi/pokemon.csv). Hacks have no box art, so this
   * makes its cover, the run page's backdrop and the home page hero.
   */
  mascot: number;
  /** Its cover's background color; white text goes on top */
  color: string;
  /**
   * The difficulty modes it lets you pick, when it has any. They change trainers' levels,
   * teams, items and EV/IV spreads, so a run of this hack has to say which one it's on.
   */
  difficulties?: Difficulty[];
  /**
   * For a version of a hack that comes as a pair (Storm Silver to Sacred Gold): the id of the
   * hack it's listed under. The New Run picker shows the pair as one, then asks which version.
   * Each version keeps its own id, data and runs.
   */
  versionOf?: string;
  /** The pair's name in the New Run picker, on the first version: "Sacred Gold / Storm Silver" */
  pairName?: string;
  /** Its saves can't be read: it numbers its Pokémon in its own way (Elite Redux) */
  noSaveSync?: boolean;
}

export interface Difficulty {
  /** Stored on the run (`Run.difficulty`), and names per-mode data files (see loadMilestones) */
  id: string;
  name: string;
  /** One line on what it changes, for the New Run picker */
  description: string;
}

/** Worked out from the hack's data by scripts/build-hack-stats.mjs. */
export interface HackStats {
  /** Pokémon in its Pokédex; missing when the source doesn't say */
  species?: number;
  /** The generations they come from, e.g. [1, 2, 3, 4] */
  generations: number[];
  /** Different Pokémon found in the wild or as gifts */
  catchable: number;
}

const RP_DOCS = "https://github.com/zhenga8533-archive/renegade-platinum-wiki/tree/main/data/documentation";
const SGSS_DOCS = "https://github.com/zhenga8533-archive/sgss-wiki/tree/main/data/documentation";
const BBVW_DOCS = "https://github.com/zhenga8533-archive/bbvw-wiki/tree/main/src/files";
const ER_DOCS = "https://github.com/ForwardFeed/ER-nextdex";
const LAZARUS_DOCS = "https://docs.google.com/spreadsheets/d/1pMw7DLrgIBFWEvCF1pXOEhAl5ksrGZQbS4wasJr7K-Y";
const REDUX_DOCS = "https://github.com/zhenga8533-archive/bbvw2-redux-wiki/tree/main/data/documentation";

// From nuzlocke.app's lists (scripts/build-app-hacks.mjs): which Pokémon are in each area and
// the bosses' teams, but not how or at what level each Pokémon is found.
const APP_DATA = "https://github.com/domtronn/nuzlocke.app";
const APP_NOTE = "Encounters list each area's Pokémon but not how they're found, their levels or rates.";
const RRSS_SUMMARY = "Drayano's take on Omega Ruby/Alpha Sapphire: every Pokémon up to Gen 6 and much tougher trainers.";

const RP_SUMMARY = "Harder trainers with set natures and IVs, a reworked Pokédex and modern typings.";
const SGSS_SUMMARY = "Tougher trainers, a smoother level curve and many more Pokémon in the wild.";
const BBVW_SUMMARY = "Drayano's Black/White: every Pokémon up to Gen 5 in the wild, tougher trainers and reworked typings and stats.";
const BBVW_NOTE = "The docs give wild Pokémon's chances but not their levels.";
const REDUX_SUMMARY = "Sword/Shield-era stats, abilities and moves, with much harder battles.";

// The modes each hack offers. Where they come from: Drayano's Redux docs (data-source/hacks/
// bbvw2-trainers.txt); Seaglass's PDF; for the others, their release threads and community
// guides, which agree on the modes but less on the details.
const REDUX_MODES: Difficulty[] = [
  { id: "easy", name: "Easy", description: "Normal's teams, a little lower in level." },
  { id: "normal", name: "Normal", description: "The standard teams and levels." },
  { id: "challenge", name: "Challenge", description: "Higher levels, and important trainers have their own, tougher teams." },
];
const SEAGLASS_MODES: Difficulty[] = [
  { id: "normal", name: "Normal", description: "The default, with soft level caps." },
  { id: "hard", name: "Hard Mode", description: "Turned on from the book on the desk in your room." },
];
const INCLEMENT_MODES: Difficulty[] = [
  { id: "normal", name: "Normal", description: "Trainers' Pokémon have no EVs." },
  { id: "hard", name: "Hard", description: "Trainers gain EVs as you progress, up to full spreads." },
  { id: "challenge", name: "Challenge", description: "Hard, and no items from the bag in trainer battles." },
];
// Elite Redux's trainer teams: the game data has a Normal team for every trainer and Elite and
// Hell teams for the important ones (ForwardFeed's ER-nextdex labels them the same way).
const ELITE_REDUX_MODES: Difficulty[] = [
  { id: "normal", name: "Normal", description: "The standard teams (Easy and Ace mode)." },
  { id: "elite", name: "Elite", description: "Much harder teams for Gym Leaders, bosses and the League." },
  { id: "hell", name: "Hell", description: "The hardest teams; where a battle has none, its Elite team." },
];
const RADICAL_RED_MODES: Difficulty[] = [
  { id: "normal", name: "Normal", description: "The standard teams; you and trainers can have EVs." },
  { id: "minimal-grinding", name: "Normal + Minimal Grinding", description: "No EVs for you or the trainers, so less grinding." },
  { id: "hardcore", name: "Hardcore", description: "Much tougher teams, route trainers turned mini-bosses; always Minimal Grinding." },
];
const UNBOUND_MODES: Difficulty[] = [
  { id: "vanilla", name: "Vanilla", description: "Closest to a regular Pokémon game." },
  { id: "difficult", name: "Difficult", description: "Stronger teams and AI, higher level caps." },
  { id: "expert", name: "Expert", description: "Competitive teams: expects you to breed and EV train." },
  { id: "insane", name: "Insane", description: "Fully EV-trained teams, no items in trainer battles, brutal AI." },
];

export const ROM_HACKS: RomHack[] = [
  { id: "renegade-platinum", name: "Renegade Platinum", baseGameId: "platinum", generation: 4, docsUrl: RP_DOCS, author: "Drayano", mascot: 10007, color: "#4b3a63", summary: RP_SUMMARY },
  { id: "sacred-gold", name: "Sacred Gold", pairName: "Sacred Gold / Storm Silver", baseGameId: "heartgold", generation: 4, docsUrl: SGSS_DOCS, author: "Drayano", mascot: 250, color: "#b8862a", summary: SGSS_SUMMARY },
  { id: "storm-silver", name: "Storm Silver", versionOf: "sacred-gold", baseGameId: "soulsilver", generation: 4, docsUrl: SGSS_DOCS, author: "Drayano", mascot: 249, color: "#56789c", summary: SGSS_SUMMARY },
  { id: "blaze-black", name: "Blaze Black", pairName: "Blaze Black / Volt White", baseGameId: "black", generation: 5, docsUrl: BBVW_DOCS, author: "Drayano", mascot: 643, color: "#3a2f2f", summary: BBVW_SUMMARY, dataNote: BBVW_NOTE },
  { id: "volt-white", name: "Volt White", versionOf: "blaze-black", baseGameId: "white", generation: 5, docsUrl: BBVW_DOCS, author: "Drayano", mascot: 644, color: "#7d8fa6", summary: BBVW_SUMMARY, dataNote: BBVW_NOTE },
  { id: "blaze-black-2-redux", name: "Blaze Black 2 Redux", pairName: "Blaze Black 2 / Volt White 2 Redux", baseGameId: "black2", generation: 5, docsUrl: REDUX_DOCS, author: "Drayano", mascot: 10022, color: "#2b2d42", difficulties: REDUX_MODES, summary: REDUX_SUMMARY },
  { id: "volt-white-2-redux", name: "Volt White 2 Redux", versionOf: "blaze-black-2-redux", baseGameId: "white2", generation: 5, docsUrl: REDUX_DOCS, author: "Drayano", mascot: 10023, color: "#6f8fb0", difficulties: REDUX_MODES, summary: REDUX_SUMMARY },
  {
    id: "emerald-seaglass", name: "Emerald Seaglass", baseGameId: "emerald", generation: 9, docsUrl: "https://ko-fi.com/nemo622", author: "Nemo622",
    mascot: 384, color: "#21867a", difficulties: SEAGLASS_MODES, summary: "A GBC-style makeover of Emerald: every Gen 1–3 Pokémon, new types, Following Pokémon and minigames.",
    dataNote: "No encounter levels or rates. Boss teams list species and levels only, and Steven's is unknown.",
  },
  {
    id: "lazarus", name: "Lazarus", baseGameId: "emerald", generation: 9, docsUrl: LAZARUS_DOCS, author: "Nemo622",
    region: "Ilios", mascot: 936, color: "#8a5a1c", noSaveSync: true,
    summary: "A new Greek-myth region, Ilios, with Pokémon up to Gen 9, new Megas, quests and bosses whose teams are drawn from pools.",
    dataNote: "Boss teams are Normal mode's. Regular trainers aren't listed. Saves can't be synced.",
  },
  {
    id: "elite-redux", name: "Elite Redux", baseGameId: "emerald", generation: 9, docsUrl: ER_DOCS, author: "Elite Redux team",
    basedOn: "Inclement Emerald", mascot: 10076, color: "#5b2a86", difficulties: ELITE_REDUX_MODES, noSaveSync: true,
    summary: "Inclement Emerald taken further: every Pokémon with three innate abilities on top of its ability, reworked moves and very hard teams.",
    dataNote: "Levels follow your party and level cap, so they aren't shown. Saves can't be synced. Its own Pokémon have no sprites.",
  },
  {
    id: "inclement-emerald", name: "Inclement Emerald", baseGameId: "emerald", generation: 7, docsUrl: "https://github.com/BuffelSaft/pokeemerald", author: "BuffelSaft",
    mascot: 10079, color: "#1f5f4f", difficulties: INCLEMENT_MODES, summary: "Emerald with Pokémon up to Gen 7, modern mechanics and a steep difficulty curve.",
    dataNote: "Wild levels follow your team (3–6 below its median level), so encounters show chances but not levels.",
  },
  {
    id: "run-and-bun", name: "Run & Bun", baseGameId: "emerald", generation: 8, docsUrl: "https://github.com/dekzeh/calc", author: "dekzeh",
    mascot: 384, color: "#2f5d8c", summary: "Emerald with Pokémon up to Gen 8, modern mechanics and very hard trainers with competitive sets.",
    dataNote: "Bosses' Megas and regional forms are named, but their types and stats aren't shown.",
  },
  {
    id: "rising-ruby", name: "Rising Ruby", baseGameId: "omegaruby", generation: 6, docsUrl: APP_DATA, author: "Drayano",
    mascot: 10078, color: "#a8231c", summary: RRSS_SUMMARY, dataNote: APP_NOTE,
  },
  {
    id: "sinking-sapphire", name: "Sinking Sapphire", baseGameId: "alphasapphire", generation: 6, docsUrl: APP_DATA, author: "Drayano",
    mascot: 10077, color: "#1d4c9c", summary: RRSS_SUMMARY, dataNote: APP_NOTE,
  },
  {
    id: "radical-red", name: "Radical Red", baseGameId: "firered", generation: 9, docsUrl: APP_DATA, author: "soupercell",
    mascot: 10048, color: "#7a1414", difficulties: RADICAL_RED_MODES, summary: "FireRed with Pokémon up to Gen 9, Mega Evolution, modern mechanics and very hard trainers.", dataNote: APP_NOTE,
  },
  {
    id: "platinum-kaizo", name: "Platinum Kaizo", baseGameId: "platinum", generation: 4,
    docsUrl: "https://docs.google.com/spreadsheets/d/1y95UYKY9HNgZjUlbeZbQ3BWf5IqcFqAkmstC-OSa6vc", author: "SinisterHoodedFigure",
    mascot: 487, color: "#3d2a4f", summary: "Platinum rebuilt to be brutally hard: every trainer remade with full sets, permanent weather and level-100 bosses.",
    dataNote: "From the community's Platinum Kaizo Docs. Trainers' IVs aren't listed, Barry's first battle isn't documented, and forms (Rotom's, Deoxys's) show as their base species.",
  },
  {
    id: "blazing-emerald", name: "Blazing Emerald", baseGameId: "emerald", generation: 8, docsUrl: APP_DATA, author: "Struedelmuffin",
    mascot: 257, color: "#c4471d",
    dataNote: `${APP_NOTE} Its own Hoenn forms and new Pokémon show without types or Pokédex entries.`,
    summary: "Emerald with Pokémon from every generation, new Hoenn forms, new areas and harder Gyms.",
  },
  {
    id: "glazed", name: "Glazed", baseGameId: "emerald", generation: 6, docsUrl: APP_DATA, author: "Lucbui",
    region: "Tunod", mascot: 491, color: "#2d3a6b", dataNote: APP_NOTE,
    summary: "A long adventure across Tunod, then Johto and an island chain: 20 Gyms, three Leagues and Pokémon up to Gen 6.",
  },
  {
    id: "new-generations", name: "New Generations", baseGameId: "firered", generation: 3, docsUrl: APP_DATA, author: "Naglu",
    mascot: 133, color: "#3c6e47", dataNote: APP_NOTE,
    summary: "FireRed with Pokémon from Gens 1–3, three battles in every Gym (Kanto's leader, Hoenn's, then a new one) and level-100 bosses.",
  },
  {
    id: "emerald-kaizo", name: "Emerald Kaizo", baseGameId: "emerald", generation: 3, docsUrl: APP_DATA, author: "SinisterHoodedFigure",
    mascot: 386, color: "#5b1f2e", summary: "Emerald rebuilt to be brutally hard: new wild Pokémon, every team remade, and a level-100 Elite Four.",
    dataNote: APP_NOTE,
  },
  {
    id: "unbound", name: "Unbound", baseGameId: "firered", generation: 8, docsUrl: "https://github.com/ydarissep/Unbound-Pokedex", author: "Skeli",
    mascot: 10086, color: "#55287a", difficulties: UNBOUND_MODES, summary: "A whole new region, Borrius, with its own story and Pokémon up to Gen 8.", region: "Borrius",
    dataNote: "Bosses on Difficult, Expert and Insane come from the community Trainers Doc, with levels at the level cap; Vanilla's from nuzlocke.app. Gifts, raids and static encounters list their Pokémon but not how or at what level they're found.",
  },
];

const STATS = hackStats as Record<string, HackStats>;

export function statsFor(hackId: string): HackStats | undefined {
  return STATS[hackId];
}

/** "Gen 1–4", "Gen 1–7" or "Gen 1, 3" */
export function generationsLabel(generations: number[]): string {
  const contiguous = generations.every((g, i) => i === 0 || g === generations[i - 1] + 1);
  if (generations.length > 1 && contiguous) return `Gen ${generations[0]}–${generations[generations.length - 1]}`;
  return `Gen ${generations.join(", ")}`;
}

export function findHack(id: string | undefined): RomHack | undefined {
  return ROM_HACKS.find((hack) => hack.id === id);
}

export function findDifficulty(hackId: string | undefined, difficultyId: string | undefined): Difficulty | undefined {
  return findHack(hackId)?.difficulties?.find((d) => d.id === difficultyId);
}

export function hacksForGame(gameId: string): RomHack[] {
  return ROM_HACKS.filter((hack) => hack.baseGameId === gameId);
}

/** The hacks as the New Run picker lists them: a pair's second version folds into its first. */
export const LISTED_HACKS = ROM_HACKS.filter((h) => !h.versionOf);

/** A hack's versions, first one first: [Sacred Gold, Storm Silver], or just [the hack]. */
export function hackVersions(id: string): RomHack[] {
  const hack = findHack(id);
  if (!hack) return [];
  const first = hack.versionOf ? findHack(hack.versionOf) ?? hack : hack;
  return [first, ...ROM_HACKS.filter((h) => h.versionOf === first.id)];
}
