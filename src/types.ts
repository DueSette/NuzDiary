// Core data types for NuzDiary.

export type RunStatus = "active" | "won" | "failed" | "abandoned";

export interface Run {
  id: string;
  name: string;
  /** Matches a `Game.id` from src/data/games.ts */
  gameId: string;
  /** Date the run started, as "YYYY-MM-DD" */
  startedOn: string;
  status: RunStatus;
  /** Optional label for a challenge or ROM hack played on that game, e.g. "Kaizo" */
  variant?: string;
  /** Free-text notes about the rules used for this run */
  rules: string;
  /** Gym badges earned so far (0–8). Missing means 0. */
  badges?: number;
  /** Encounters in the order they were recorded */
  encounters: Encounter[];
}

/**
 * What happened with the first encounter on a location:
 * - caught: it joined the run
 * - failed: it fled or fainted before it could be caught
 * - skipped: it didn't count (e.g. a duplicate under the dupes clause)
 */
export type EncounterOutcome = "caught" | "failed" | "skipped";

export interface Encounter {
  id: string;
  /** Where it happened, e.g. "Route 101" */
  location: string;
  species: string;
  /** Level when met, if known */
  level?: number;
  outcome: EncounterOutcome;
  /** Only used when the outcome is "caught" */
  nickname?: string;
  /**
   * Where a caught Pokémon is now. Only used when the outcome is "caught".
   * Optional so files saved before this field existed still load; missing means "box".
   */
  status?: PokemonStatus;
  /** Party slot (0–5). Only set when `status` is "team". */
  slot?: number;
  /** How it died. Only set when `status` is "dead". */
  death?: Death;
}

/**
 * A caught Pokémon is either in the active team (max 6), stored in the PC box,
 * or dead, which in a Nuzlocke is permanent.
 */
export type PokemonStatus = "team" | "box" | "dead";

export const TEAM_SIZE = 6;
export const BADGE_COUNT = 8;

export interface Death {
  /** Where it died, e.g. "Rustboro Gym" */
  location: string;
  /** What killed it, e.g. "Crit from Roxanne's Nosepass" */
  cause: string;
  /** Level when it died, if known */
  level?: number;
}

/** A caught Pokémon's current status, treating a missing value as "box". */
export function pokemonStatus(encounter: Encounter): PokemonStatus {
  return encounter.status ?? "box";
}
