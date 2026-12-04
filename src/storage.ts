// Loading and saving NuzDiary's data.
//
// The rest of the app only calls `loadRuns()` and `saveRuns()`, and never needs to know
// where the data actually goes. Two backends implement the same interface:
// - Desktop (inside Tauri): a JSON file on disk, through the Rust commands in src-tauri/src/lib.rs
// - Browser (plain `npm run dev`, or a future web version): the browser's localStorage
// A future online version could add a third backend (e.g. a server) without touching any component.

import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Run } from "./types";

/** Shape of the saved file. `version` lets future releases upgrade older files. */
interface SaveFile {
  version: number;
  runs: Run[];
}

const CURRENT_VERSION = 1;

/** Something that can read and write the saved data as a JSON string. */
interface StorageBackend {
  read(): Promise<string | null>;
  write(contents: string): Promise<void>;
}

const tauriBackend: StorageBackend = {
  read: () => invoke<string | null>("load_data"),
  write: (contents) => invoke("save_data", { contents }),
};

const BROWSER_KEY = "nuzdiary-data";

const browserBackend: StorageBackend = {
  read: async () => localStorage.getItem(BROWSER_KEY),
  write: async (contents) => localStorage.setItem(BROWSER_KEY, contents),
};

// Picked once, when the app starts.
const backend = isTauri() ? tauriBackend : browserBackend;

/** Loads all runs. Returns an empty list the very first time, when nothing is saved yet. */
export async function loadRuns(): Promise<Run[]> {
  const contents = await backend.read();
  if (contents === null) return [];

  const data = JSON.parse(contents) as SaveFile;
  if (data.version !== CURRENT_VERSION || !Array.isArray(data.runs)) {
    throw new Error(`Unrecognized save file (version ${data.version}).`);
  }
  return data.runs.map(upgradeRun);
}

/**
 * Brings runs saved by older versions of the app up to date when they're loaded.
 * - The "skipped" outcome was removed: those encounters count as failed.
 */
function upgradeRun(run: Run): Run {
  return {
    ...run,
    encounters: run.encounters.map((e) =>
      (e.outcome as string) === "skipped" ? { ...e, outcome: "failed" } : e,
    ),
  };
}

/** Saves all runs, replacing what was saved before. */
export async function saveRuns(runs: Run[]): Promise<void> {
  const data: SaveFile = { version: CURRENT_VERSION, runs };
  // Pretty-printed (2-space indent) so the file is readable if you open it.
  await backend.write(JSON.stringify(data, null, 2));
}
