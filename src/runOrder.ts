// The order runs are listed in: the one played most recently first.

import type { Run } from "./types";

/**
 * Most recently opened or changed first. Runs from before this was recorded count from the day
 * they started ("YYYY-MM-DD" sorts before any time that day, so they come after ones played since).
 */
export function byLastPlayed(a: Run, b: Run): number {
  return (b.lastPlayedAt ?? b.startedOn).localeCompare(a.lastPlayedAt ?? a.startedOn) || b.startedOn.localeCompare(a.startedOn);
}
