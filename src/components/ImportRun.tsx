import { useRef } from "react";
import { findGame } from "../data/games";
import { findHack } from "../data/hacks";
import { formatUpdated } from "../labels";
import { caughtPokemon, deadPokemon } from "../party";
import { compareUpdated, readRunFile, type IfHere, type ImportedRuns } from "../runFiles";
import { lastUpdated } from "../runOrder";
import type { Run } from "../types";

const isKnownGame = (run: Run) => !!findGame(run.gameId) && (!run.hackId || !!findHack(run.hackId));

interface ImportRunButtonProps {
  onPicked: (imported: ImportedRuns) => void;
  onError: (message: string) => void;
}

/** Picks a file made by "Export run" or "Export all" and reads the runs in it. */
export function ImportRunButton({ onPicked, onError }: ImportRunButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button className="button-secondary" onClick={() => input.current?.click()} title="Add runs exported from another device">
        Import
      </button>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // so picking the same file again still counts
          file
            ?.text()
            .then((contents) => onPicked(readRunFile(contents, isKnownGame)))
            .catch((e) => onError(e instanceof Error ? e.message : String(e)));
        }}
      />
    </>
  );
}

const progress = (run: Run) =>
  `${caughtPokemon(run.encounters).length} caught, ${deadPokemon(run.encounters).length} dead, ${run.badges ?? 0} badges, updated ${formatUpdated(lastUpdated(run))}`;

/** An imported run and the copy of it that's already here */
export interface Conflict {
  imported: Run;
  here: Run;
}

interface ImportConflictsProps {
  conflicts: Conflict[];
  /** How many runs in the file aren't here yet, and get added whatever is chosen */
  added: number;
  onChoose: (choice: IfHere) => void;
  onCancel: () => void;
}

/** Asks what to do with imported runs that are already on this device. */
export function ImportConflicts({ conflicts, added, onChoose, onCancel }: ImportConflictsProps) {
  const several = conflicts.length > 1;
  return (
    <div className="import-conflict" role="alert">
      <strong>{several ? `${conflicts.length} of these runs are` : `“${conflicts[0].here.name}” is`} already on this device</strong>
      <div className="import-conflict-runs">
        {conflicts.map(({ imported, here }) => {
          const newer = compareUpdated(imported, here);
          return (
            <div key={here.id}>
              {several && <strong>{here.name}</strong>}
              <ul>
                <li>
                  In the file: {progress(imported)}
                  {newer > 0 && " (newer)"}
                </li>
                <li>
                  On this device: {progress(here)}
                  {newer < 0 && " (newer)"}
                </li>
              </ul>
            </div>
          );
        })}
      </div>
      <p>
        {added > 0 && `The file's other ${added === 1 ? "run is" : `${added} runs are`} added either way. `}
        Replacing can't be undone.
      </p>
      <div className="import-conflict-actions">
        {several && (
          <button className="button-small" onClick={() => onChoose("newer")}>
            Keep the newer of each
          </button>
        )}
        <button className="button-small" onClick={() => onChoose("replace")}>
          {several ? "Replace all with the file" : "Replace with the file"}
        </button>
        <button className="button-small" onClick={() => onChoose("keep-both")}>
          Keep both
        </button>
        <button className="button-link" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
