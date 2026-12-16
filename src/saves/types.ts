// What NuzDiary reads out of an in-game save file, the same shape for every generation.
// The parsers (gen1.ts, and later the other generations) only read: merging a save into a run is
// a separate step, so nothing here knows about runs.

/** Where a Pokémon sits in the save */
export type SavePlace = { kind: "party" } | { kind: "box"; box: number /** 1-based, as the game shows it */ };

export interface SavePokemon {
  /** National Pokédex number */
  speciesId: number;
  /** The name the game shows: the nickname, or the species name in the game's own spelling */
  nickname: string;
  /** False when `nickname` is just the species name */
  isNicknamed: boolean;
  level: number;
  /** Original trainer */
  otName: string;
  otId: number;
  /**
   * Stays the same for this Pokémon for life, through evolutions and box moves, so syncs can tell
   * which run Pokémon it is. From Gen 3 on it's the personality value; Gen 1 and 2 have none, so
   * it's built from the trainer ID and the Pokémon's DVs (rarely, two Pokémon can share one).
   */
  pid: number;
  /** Move ids (PokéAPI's, which match the games') */
  moves: number[];
  place: SavePlace;
  /** Gen 2 (Crystal) on: where and at what level it was caught. Gen 1 saves don't record it. */
  metLocation?: number;
  metLevel?: number;
  /** Gen 3 on */
  nature?: string;
  /** Gen 4 on: the form's index (Unown's letter, Shellos's sea, Burmy's cloak...), 0 for the usual one */
  form?: number;
  /** The form's name when the parser knows it, e.g. "Alolan" (ROM hacks with added forms) */
  formName?: string;
  /** Gen 3: the species number as the save stores it (a ROM hack's own numbering), for tools that decode it themselves */
  rawSpecies?: number;
  /** Gen 3: the held item's number as the save stores it, 0 for none */
  heldItem?: number;
  /** Gen 3: individual values, 0–31 */
  ivs?: Stats;
  /** Gen 3: effort values */
  evs?: Stats;
  /** Gen 3: which of the species' ability slots it has (0 or 1; Inclement Emerald also 2, its hidden ability) */
  abilityNum?: number;
}

export interface Stats {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
}

export interface SaveData {
  generation: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  /** When the save tells versions of a generation apart, e.g. "crystal" and "gold-silver" */
  version?: string;
  trainer: {
    name: string;
    id: number;
    /** Gen 2 (Crystal) on */
    gender?: "male" | "female";
  };
  /** Badge i (0-based, the game's order) earned or not; empty for Gen 7, which has island trials instead */
  badges: boolean[];
  /** National Pokédex numbers */
  dexSeen: number[];
  dexCaught: number[];
  /** Not read for Gold, Silver and Crystal */
  playTime?: { hours: number; minutes: number; seconds: number };
  party: SavePokemon[];
  /** Box i is boxes[i - 1]; boxes the game hasn't set up yet are empty */
  boxes: SavePokemon[][];
  /** Pokémon left out because their species couldn't be identified (e.g. a ROM hack's new ones) */
  unidentified?: number;
  /**
   * Gen 3: the ROM hack the save turned out to be from, judged by how it numbers its Pokémon (a
   * hack id from src/data/hacks.ts), null when it numbers them like the original games, undefined
   * when it can't tell. Only hacks with their own numbering can be told apart.
   */
  detectedHack?: string | null;
}

/**
 * What the run says about the save, for what the file alone can't tell: which of a generation's
 * games it is, and how a ROM hack numbers its species.
 */
export interface SaveHint {
  /** The run's game id (a ROM hack's base game) */
  game?: string;
  /** The run's ROM hack id */
  hack?: string;
}

/** A file we can't read, with a message for the player */
export class SaveError extends Error {}
