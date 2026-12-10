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
const REDUX_DOCS = "https://github.com/zhenga8533-archive/bbvw2-redux-wiki/tree/main/data/documentation";

// From nuzlocke.app's lists (scripts/build-app-hacks.mjs): which Pokémon are in each area and
// the bosses' teams, but not how or at what level each Pokémon is found.
const APP_DATA = "https://github.com/domtronn/nuzlocke.app";
const APP_NOTE = "Encounters list each area's Pokémon but not how they're found, their levels or rates.";
const RRSS_SUMMARY = "Drayano's take on Omega Ruby/Alpha Sapphire: every Pokémon up to Gen 6 and much tougher trainers.";

const RP_SUMMARY = "Harder trainers with set natures and IVs, a reworked Pokédex and modern typings.";
const SGSS_SUMMARY = "Tougher trainers, a smoother level curve and many more Pokémon in the wild.";
const REDUX_SUMMARY = "Sword/Shield-era stats, abilities and moves, with much harder battles.";

export const ROM_HACKS: RomHack[] = [
  { id: "renegade-platinum", name: "Renegade Platinum", baseGameId: "platinum", generation: 4, docsUrl: RP_DOCS, author: "Drayano", mascot: 10007, color: "#4b3a63", summary: RP_SUMMARY },
  { id: "sacred-gold", name: "Sacred Gold", baseGameId: "heartgold", generation: 4, docsUrl: SGSS_DOCS, author: "Drayano", mascot: 250, color: "#b8862a", summary: SGSS_SUMMARY },
  { id: "storm-silver", name: "Storm Silver", baseGameId: "soulsilver", generation: 4, docsUrl: SGSS_DOCS, author: "Drayano", mascot: 249, color: "#56789c", summary: SGSS_SUMMARY },
  { id: "blaze-black-2-redux", name: "Blaze Black 2 Redux", baseGameId: "black2", generation: 5, docsUrl: REDUX_DOCS, author: "Drayano", mascot: 10022, color: "#2b2d42", summary: REDUX_SUMMARY },
  { id: "volt-white-2-redux", name: "Volt White 2 Redux", baseGameId: "white2", generation: 5, docsUrl: REDUX_DOCS, author: "Drayano", mascot: 10023, color: "#6f8fb0", summary: REDUX_SUMMARY },
  {
    id: "emerald-seaglass", name: "Emerald Seaglass", baseGameId: "emerald", generation: 9, docsUrl: "https://ko-fi.com/nemo622", author: "Nemo622",
    mascot: 384, color: "#21867a", summary: "A GBC-style makeover of Emerald: every Gen 1–3 Pokémon, new types, Following Pokémon and minigames.",
    dataNote: "No encounter levels or rates. Boss teams list species and levels only, and Steven's is unknown.",
  },
  {
    id: "inclement-emerald", name: "Inclement Emerald", baseGameId: "emerald", generation: 7, docsUrl: APP_DATA, author: "BLAx501!",
    mascot: 10079, color: "#1f5f4f", summary: "Emerald with Pokémon up to Gen 7, modern mechanics and a steep difficulty curve.", dataNote: APP_NOTE,
  },
  {
    id: "rising-ruby", name: "Rising Ruby", baseGameId: "ruby", generation: 6, docsUrl: APP_DATA, author: "Drayano",
    mascot: 10078, color: "#a8231c", summary: RRSS_SUMMARY, basedOn: "Omega Ruby", dataNote: APP_NOTE,
  },
  {
    id: "sinking-sapphire", name: "Sinking Sapphire", baseGameId: "sapphire", generation: 6, docsUrl: APP_DATA, author: "Drayano",
    mascot: 10077, color: "#1d4c9c", summary: RRSS_SUMMARY, basedOn: "Alpha Sapphire", dataNote: APP_NOTE,
  },
  {
    id: "radical-red", name: "Radical Red", baseGameId: "firered", generation: 9, docsUrl: APP_DATA, author: "soupercell",
    mascot: 10048, color: "#7a1414", summary: "FireRed with Pokémon up to Gen 9, Mega Evolution, modern mechanics and very hard trainers.", dataNote: APP_NOTE,
  },
  {
    id: "unbound", name: "Unbound", baseGameId: "firered", generation: 8, docsUrl: APP_DATA, author: "Skeli",
    mascot: 10086, color: "#55287a", summary: "A whole new region, Borrius, with its own story and Pokémon up to Gen 8.", region: "Borrius", dataNote: APP_NOTE,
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

export function hacksForGame(gameId: string): RomHack[] {
  return ROM_HACKS.filter((hack) => hack.baseGameId === gameId);
}
