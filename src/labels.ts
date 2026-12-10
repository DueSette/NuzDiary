// Human-readable text for values stored in the data, shared by several components.

import { findGame } from "./data/games";
import { findDifficulty, findHack } from "./data/hacks";
import type { EncounterOutcome, Run, RunStatus } from "./types";

export const STATUS_LABELS: Record<RunStatus, string> = {
  active: "In progress",
  won: "Won",
  failed: "Failed",
  abandoned: "Abandoned",
};

/** A symbol for each status, shown on its badge */
export const STATUS_ICONS: Record<RunStatus, string> = {
  active: "●",
  won: "★",
  failed: "✖",
  abandoned: "⚑",
};

export const OUTCOME_LABELS: Record<EncounterOutcome, string> = {
  caught: "Caught",
  failed: "Failed",
};

/** Turns "2026-12-04" into a readable date in the user's locale, e.g. "4 Dec 2026". */
export function formatDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** The game a run is played on, including its variant, e.g. "Emerald Kaizo" or "Renegade Platinum". */
export function runGameLabel(run: Pick<Run, "gameId" | "variant" | "hackId">): string {
  const name = findHack(run.hackId)?.name ?? findGame(run.gameId)?.name ?? "Unknown game";
  return run.variant ? `${name} ${run.variant}` : name;
}

/** " · Expert" for a run on a hack's difficulty mode, else "": to follow runGameLabel. */
export function difficultySuffix(run: Pick<Run, "hackId" | "difficulty">): string {
  const difficulty = findDifficulty(run.hackId, run.difficulty);
  return difficulty ? ` · ${difficulty.name}` : "";
}
