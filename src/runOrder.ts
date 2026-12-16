// The order runs are listed in: the one played most recently first.

import type { Run, RunStatus } from "./types";

/**
 * Most recently opened or changed first. Runs from before this was recorded count from the day
 * they started ("YYYY-MM-DD" sorts before any time that day, so they come after ones played since).
 */
export function byLastPlayed(a: Run, b: Run): number {
  return (b.lastPlayedAt ?? b.startedOn).localeCompare(a.lastPlayedAt ?? a.startedOn) || b.startedOn.localeCompare(a.startedOn);
}

/**
 * When the run last changed. Runs from before this was recorded fall back on their last sync,
 * then on when they were last opened, then on the day they started.
 */
export function lastUpdated(run: Run): string {
  return run.updatedAt ?? run.save?.syncedAt ?? run.lastPlayedAt ?? run.startedOn;
}

/** Most recently changed first */
export function byLastUpdated(a: Run, b: Run): number {
  return lastUpdated(b).localeCompare(lastUpdated(a)) || b.startedOn.localeCompare(a.startedOn);
}

/** The home page's sections, live runs first; abandoned runs count as lost */
export const RUN_GROUPS: { id: string; label: string; statuses: RunStatus[] }[] = [
  { id: "live", label: "Live", statuses: ["active"] },
  { id: "won", label: "Won", statuses: ["won"] },
  { id: "lost", label: "Lost", statuses: ["failed", "abandoned"] },
];

/** The runs by section, each most recently changed first; empty sections are left out */
export function groupRuns(runs: Run[]): { id: string; label: string; runs: Run[] }[] {
  return RUN_GROUPS.map(({ id, label, statuses }) => ({
    id,
    label,
    runs: runs.filter((r) => statuses.includes(r.status)).sort(byLastUpdated),
  })).filter((g) => g.runs.length > 0);
}
