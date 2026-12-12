// Things that just happened (a catch, a beaten trainer), so their sprites can play a short
// animation once: when it happens, not every time the page is opened. Kept in memory only.

const recent = new Map<string, number>();

/** How long after the event a newly shown sprite still animates */
const WINDOW_MS = 2500;

export function markJustHappened(key: string) {
  recent.set(key, Date.now());
}

export function justHappened(key: string): boolean {
  const at = recent.get(key);
  return at !== undefined && Date.now() - at < WINDOW_MS;
}

export const caughtKey = (encounterId: string) => `caught:${encounterId}`;
export const defeatedKey = (milestoneId: string) => `defeated:${milestoneId}`;
