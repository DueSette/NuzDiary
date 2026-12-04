// Core data types for NuzDiary. Pokémon (team / box / graveyard) will be added in a later step.

export type RunStatus = "active" | "won" | "failed" | "abandoned";

export interface Run {
  id: string;
  name: string;
  /** Matches a `Game.id` from src/data/games.ts */
  gameId: string;
  /** Date the run started, as "YYYY-MM-DD" */
  startedOn: string;
  status: RunStatus;
  /** Free-text notes about the rules used for this run */
  rules: string;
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
}
