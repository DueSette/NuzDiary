// Run files: one run, or all of them, as a JSON file, to move it to another device or keep as a backup.
// Making and checking the file's contents, with no React or disk access, so it can be tested
// with `npm test`. Saving the file is in runExport.ts.

import { lastUpdated } from "./runOrder.ts";
import type { Encounter, Run } from "./types.ts";

/** Marks a file as one of ours: with one run, or with all of them */
const KIND = "nuzdiary-run";
const ALL_KIND = "nuzdiary-runs";
/** Raise it when older versions of the app couldn't use the file any more */
const VERSION = 1;

/**
 * The run without what only makes sense on this device: where the linked in-game save is. The
 * path also has the player's user name in it, and one from a file shouldn't be read or watched.
 */
function portable(run: Run): Run {
  if (!run.save) return run;
  const { path: _path, modifiedAt: _modifiedAt, ...save } = run.save;
  return { ...run, save };
}

export function writeRunFile(run: Run, now = new Date()): string {
  return JSON.stringify({ kind: KIND, version: VERSION, exportedAt: now.toISOString(), run: portable(run) }, null, 2);
}

export function writeAllRunsFile(runs: Run[], now = new Date()): string {
  return JSON.stringify({ kind: ALL_KIND, version: VERSION, exportedAt: now.toISOString(), runs: runs.map(portable) }, null, 2);
}

/** "NuzDiary runs 2026-12-23.nuzdiary.json", with the player's local date */
export function allRunsFileName(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `NuzDiary runs ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.nuzdiary.json`;
}

/** "Yellow Nuzlocke.nuzdiary.json", without characters that file names can't have */
export function runFileName(run: Pick<Run, "name">): string {
  const name = run.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, 80).trim();
  return `${name || "Run"}.nuzdiary.json`;
}

type Fields = Record<string, unknown>;
const isObject = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === "string";
const isStrings = (value: unknown) => Array.isArray(value) && value.every(isString);
/** Missing, or passes the check */
const optional = (value: unknown, check: (value: unknown) => boolean) => value === undefined || check(value);

function isEncounter(value: unknown): value is Encounter {
  return (
    isObject(value) &&
    [value.id, value.location, value.species].every(isString) &&
    (value.outcome === "caught" || value.outcome === "failed") &&
    optional(value.status, (s) => s === "team" || s === "box" || s === "dead") &&
    optional(value.nickname, isString) &&
    optional(value.evolvedFrom, isStrings) &&
    optional(value.moves, isStrings) &&
    optional(value.death, (d) => isObject(d) && isString(d.location) && isString(d.cause))
  );
}
const isEncounters = (value: unknown) => Array.isArray(value) && value.every(isEncounter);

/** Checks everything the pages rely on, so a damaged file can't become a run that won't open. */
function isRun(value: unknown): value is Run {
  return (
    isObject(value) &&
    [value.id, value.name, value.gameId, value.rules].every(isString) &&
    isString(value.startedOn) && /^\d{4}-\d{2}-\d{2}$/.test(value.startedOn) &&
    ["active", "won", "failed", "abandoned"].includes(value.status as string) &&
    isEncounters(value.encounters) &&
    [value.hackId, value.variant, value.difficulty, value.playingAs, value.companionId].every((v) => optional(v, isString)) &&
    [value.lastPlayedAt, value.updatedAt].every((v) => optional(v, (at) => isString(at) && !Number.isNaN(Date.parse(at)))) &&
    optional(value.badges, (n) => Number.isInteger(n) && (n as number) >= 0) &&
    [value.defeated, value.randomized].every((v) => optional(v, isStrings)) &&
    optional(value.ruleset, (r) => isObject(r) && isString(r.preset) && isStrings(r.optional) && isStrings(r.custom)) &&
    optional(value.save, (s) => isObject(s) && isString(s.fileName) && isString(s.trainerName)) &&
    optional(value.syncHistory, (h) =>
      Array.isArray(h) && h.every((r) => isObject(r) && isString(r.at) && isString(r.summary) && isEncounters(r.before)),
    )
  );
}

/** What a file had in it: its runs, and the names of those this app can't use */
export interface ImportedRuns {
  runs: Run[];
  skipped: string[];
}

/**
 * The runs in a file's contents. Throws an Error to show the player when it isn't a run file, or
 * none of its runs can be used: damaged, or for a game this version doesn't have (`isKnownGame`).
 * In a file with several, those are left out and named instead, so the rest can still be imported.
 */
export function readRunFile(contents: string, isKnownGame: (run: Run) => boolean): ImportedRuns {
  let file: unknown;
  try {
    file = JSON.parse(contents);
  } catch {
    file = null;
  }
  if (!isObject(file) || (file.kind !== KIND && file.kind !== ALL_KIND)) throw new Error("That's not a file exported from NuzDiary.");
  if (typeof file.version !== "number" || file.version > VERSION) {
    throw new Error("That file was exported from a newer version of NuzDiary. Update the app on this device first.");
  }
  const found: unknown[] = file.kind === KIND ? [file.run] : Array.isArray(file.runs) ? file.runs : [];
  const valid = found.filter(isRun);
  const runs = valid.filter(isKnownGame).map(portable);
  if (!runs.length) {
    throw new Error(
      valid.length
        ? `That's for a game this version of NuzDiary doesn't have. Update the app on this device first.`
        : "That file is damaged, so it can't be imported.",
    );
  }
  const skipped = found.filter((run) => !isRun(run) || !isKnownGame(run)).map((run) => (isObject(run) && isString(run.name) ? run.name : "an unnamed run"));
  return { runs, skipped };
}

/** What to do with imported runs that are already here */
export type IfHere = "newer" | "replace" | "keep-both";

/**
 * The runs with an imported one added. When it's already here, it replaces that one ("newer":
 * only if it changed more recently) or is added next to it as a copy, with its own id.
 */
export function addImported(runs: Run[], imported: Run, ifHere: IfHere, newId: () => string): { runs: Run[]; id: string } {
  const here = runs.find((run) => run.id === imported.id);
  if (!here) return { runs: [imported, ...runs], id: imported.id };
  if (ifHere === "newer" && compareUpdated(imported, here) <= 0) return { runs, id: here.id };
  if (ifHere === "keep-both") {
    const copy = { ...imported, id: newId(), name: `${imported.name} (imported)` };
    return { runs: [copy, ...runs], id: copy.id };
  }
  // Still the same in-game save: keep knowing where it is on this device
  const samePlace = imported.save && here.save?.path && here.save.trainerId === imported.save.trainerId && here.save.fileName === imported.save.fileName;
  const replaced = samePlace ? { ...imported, save: { ...imported.save!, path: here.save!.path } } : imported;
  return { runs: runs.map((run) => (run === here ? replaced : run)), id: imported.id };
}

/** Above 0 when `a` changed more recently than `b` */
export function compareUpdated(a: Run, b: Run): number {
  return Date.parse(lastUpdated(a)) - Date.parse(lastUpdated(b));
}
