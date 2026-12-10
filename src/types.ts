// Core data types for NuzDiary.

import type { RulePreset } from "./data/rules";

export interface Ruleset {
  preset: RulePreset;
  /** Ids of the optional rules chosen, from OPTIONAL_RULES in src/data/rules.ts */
  optional: string[];
  /** The player's own rules, in their words */
  custom: string[];
}

export type RunStatus = "active" | "won" | "failed" | "abandoned";

export interface Run {
  id: string;
  name: string;
  /** Matches a `Game.id` from src/data/games.ts */
  gameId: string;
  /** Date the run started, as "YYYY-MM-DD" */
  startedOn: string;
  status: RunStatus;
  /** Label like "Kaizo" from older runs. No longer asked for, but still shown and grouped by. */
  variant?: string;
  /** Id of the ROM hack whose encounter data this run uses (src/data/hacks.ts). Missing means the official game. */
  hackId?: string;
  /** The hack's difficulty mode (a `Difficulty.id` in hacks.ts), for hacks that have them */
  difficulty?: string;
  /** Free-text rules notes. Older runs kept all their rules here; new runs use `ruleset`. */
  rules: string;
  /** The rules chosen when the run was created. Missing on runs made before rule presets existed. */
  ruleset?: Ruleset;
  /** Gym badges earned so far, kept in step with beaten gym milestones for the run list. Missing means 0. */
  badges?: number;
  /**
   * Who the player is playing as, in games where it changes the data (see src/data/characters.ts):
   * in Ruby/Sapphire/Emerald it decides whether the rival is May or Brendan.
   */
  playingAs?: string;
  /** Ids of the milestones (major battles) beaten, from src/data/milestones/<game>.json */
  defeated?: string[];
  /**
   * The encounter id of the caught Pokémon shown as the run's companion. Missing means the
   * first one caught that's still alive (see companionOf in src/party.ts).
   */
  companionId?: string;
  /** Encounters in the order they were recorded */
  encounters: Encounter[];
}

/**
 * What happened with the first encounter on a location:
 * - caught: it joined the run
 * - failed: it fled or fainted before it could be caught
 */
export type EncounterOutcome = "caught" | "failed";

export interface Encounter {
  id: string;
  /** Where it happened, e.g. "Route 101" */
  location: string;
  /** The area's id in the game's encounter data, when picked from the list */
  areaId?: string;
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
  /** The species it was before evolving, oldest first. `species` is always the current one. */
  evolvedFrom?: string[];
}

/**
 * A caught Pokémon is either in the active team (max 6), stored in the PC box,
 * or dead, which in a Nuzlocke is permanent.
 */
export type PokemonStatus = "team" | "box" | "dead";

export const TEAM_SIZE = 6;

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
