// Human-readable text for values stored in the data, shared by several components.

import type { EncounterOutcome, RunStatus } from "./types";

export const STATUS_LABELS: Record<RunStatus, string> = {
  active: "In progress",
  won: "Won",
  failed: "Failed",
  abandoned: "Abandoned",
};

export const OUTCOME_LABELS: Record<EncounterOutcome, string> = {
  caught: "Caught",
  failed: "Failed",
  skipped: "Skipped",
};

/** Turns "2026-12-04" into a readable date in the user's locale, e.g. "4 Dec 2026". */
export function formatDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
