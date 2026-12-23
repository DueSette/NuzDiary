// Saving a run file: the system's save dialog in the desktop app, a download in the browser.

import { invoke, isTauri } from "@tauri-apps/api/core";
import { allRunsFileName, runFileName, writeAllRunsFile, writeRunFile } from "./runFiles";
import type { Run } from "./types";

export const exportRun = (run: Run) => saveFile(runFileName(run), writeRunFile(run));
export const exportAllRuns = (runs: Run[]) => saveFile(allRunsFileName(), writeAllRunsFile(runs));

/** Returns whether the file was saved: false when the player cancelled the dialog. */
async function saveFile(fileName: string, contents: string): Promise<boolean> {
  if (isTauri()) return invoke<boolean>("export_run", { fileName, contents });

  const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Not straight away: some browsers only start reading it after the click
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
