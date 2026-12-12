// Getting an in-game save's bytes. In the desktop app the player picks it in a file dialog, which
// gives its path: NuzDiary keeps the path on the run, re-reads it for "Sync now", and checks when it
// last changed to notice new in-game saves. In the browser there's no path, only the picked file.

import { invoke, isTauri } from "@tauri-apps/api/core";
import { parseSave, SaveError } from "./saves/index.ts";
import type { SaveData, SaveHint } from "./saves/types.ts";

export interface PickedSave {
  save: SaveData;
  /** The file's contents, to read it again if the run's game changes (see reparse) */
  bytes: Uint8Array;
  fileName: string;
  /** Desktop app only */
  path?: string;
  /** When the file last changed (ms since 1970), desktop app only */
  modifiedAt?: number;
}

/** Whether saves can be re-read and watched by path */
export const canWatchSaves = isTauri();

const fileNameOf = (path: string) => path.split(/[\\/]/).pop() || path;

function parse(bytes: Uint8Array, fileName: string, hint?: SaveHint): SaveData {
  try {
    return parseSave(bytes, hint);
  } catch (error) {
    if (error instanceof SaveError) throw error;
    throw new SaveError(`Couldn't read ${fileName}: ${error}`);
  }
}

/** Reads a save the browser's file picker gave us. `hint`: see parseSave. */
export async function readSaveFile(file: File, hint?: SaveHint): Promise<PickedSave> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { save: parse(bytes, file.name, hint), bytes, fileName: file.name };
}

/** The same save read again for another game, e.g. after the New Run page's game changes */
export function reparse(picked: PickedSave, hint: SaveHint): PickedSave {
  return { ...picked, save: parse(picked.bytes, picked.fileName, hint) };
}

/** Desktop app: reads the save at `path` */
export async function readSaveAt(path: string, hint?: SaveHint): Promise<PickedSave> {
  const modifiedAt = await saveModifiedAt(path);
  if (modifiedAt === null) throw new SaveError(`Can't find ${fileNameOf(path)} any more. Was it moved or renamed?`);
  let buffer: ArrayBuffer;
  try {
    buffer = await invoke<ArrayBuffer>("read_save", { path });
  } catch (error) {
    throw new SaveError(String(error));
  }
  const bytes = new Uint8Array(buffer);
  return { save: parse(bytes, fileNameOf(path), hint), bytes, fileName: fileNameOf(path), path, modifiedAt };
}

/** Desktop app: opens the file dialog and reads the save picked, or null if cancelled */
export async function chooseSave(hint?: SaveHint): Promise<PickedSave | null> {
  const { open } = await import("@tauri-apps/plugin-dialog");
  const path = await open({ title: "Choose your in-game save", multiple: false, directory: false });
  return path ? readSaveAt(path, hint) : null;
}

/** Desktop app: when the save last changed, or null if it's not there */
export async function saveModifiedAt(path: string): Promise<number | null> {
  return (await invoke<number | null>("save_modified", { path }).catch(() => null)) ?? null;
}

// A save picked on the New Run page, waiting to be reviewed once the run exists.
// Read with pendingSync and cleared once reviewed, not taken on read: React runs a page's first
// render twice in development.
const pending = new Map<string, PickedSave>();
export const setPendingSync = (runId: string, picked: PickedSave) => pending.set(runId, picked);
export const pendingSync = (runId: string) => pending.get(runId);
export const clearPendingSync = (runId: string) => pending.delete(runId);
