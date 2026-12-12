import { useEffect, useState } from "react";
import { canWatchSaves, readSaveAt, saveModifiedAt, type PickedSave } from "../saveFiles";
import { formatSyncTime, undoLastSync } from "../sync";
import type { Run } from "../types";
import { SaveChooser } from "./SavePicker";

/** How often the desktop app checks whether the linked save changed */
const WATCH_INTERVAL_MS = 3000;

interface RunSyncBarProps {
  run: Run;
  onChange: (run: Run) => void;
  /** A save has been read and should be reviewed */
  onReview: (picked: PickedSave) => void;
}

/**
 * The slim strip under the run's header: sync from the save, when it was last synced, and undo.
 * In the desktop app it re-reads the linked save in one click and watches it, lighting up when
 * the player saves in-game.
 */
export function RunSyncBar({ run, onChange, onReview }: RunSyncBarProps) {
  const [error, setError] = useState<string | null>(null);
  const [confirmingUndo, setConfirmingUndo] = useState(false);
  // When the linked file last changed: undefined until checked, null if it's not there
  const [modifiedAt, setModifiedAt] = useState<number | null | undefined>();
  const linked = run.save;
  const path = canWatchSaves ? linked?.path : undefined;
  const lastSync = run.syncHistory?.[run.syncHistory.length - 1];
  const hint = { game: run.gameId, hack: run.hackId };

  useEffect(() => {
    setModifiedAt(undefined);
    if (!path) return;
    let cancelled = false;
    const check = () => saveModifiedAt(path).then((t) => !cancelled && setModifiedAt(t));
    check();
    const timer = setInterval(check, WATCH_INTERVAL_MS);
    // Saving in an emulator usually happens in another window: check as soon as we're back
    window.addEventListener("focus", check);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [path]);

  const missing = path !== undefined && modifiedAt === null;
  const changed = !!path && !!modifiedAt && modifiedAt > (linked?.modifiedAt ?? 0);

  function review(picked: PickedSave) {
    setError(null);
    onReview(picked);
  }

  function syncLinked() {
    readSaveAt(path!, hint).then(review, (e) => setError(e instanceof Error ? e.message : String(e)));
  }

  const label = (
    <>
      <span aria-hidden>⟳</span> {changed ? "Review changes" : linked ? "Sync now" : "Sync from save"}
    </>
  );

  let status;
  if (!linked) status = "Fill in catches, evolutions and deaths from your in-game save";
  else if (missing) status = <span className="run-sync-alert">Can't find {linked.fileName}. Was it moved?</span>;
  else
    status = (
      <>
        <span className="run-sync-file" title={linked.path}>
          {linked.fileName}
        </span>
        {changed ? (
          <span className="run-sync-new"> · saved in-game since the last sync</span>
        ) : linked.syncedAt ? (
          ` · synced ${formatSyncTime(linked.syncedAt)}`
        ) : (
          " · not synced yet"
        )}
      </>
    );

  return (
    <>
      <div className={`run-sync ${changed ? "run-sync-changed" : ""}`}>
        {path && !missing ? (
          <button className="run-sync-button" onClick={syncLinked} title={`Read ${linked!.fileName} again`}>
            {label}
          </button>
        ) : (
          <SaveChooser
            className="run-sync-button"
            hint={hint}
            onPicked={review}
            onError={setError}
            title={linked ? `Pick ${linked.fileName} again (or another save) to sync` : "Pick your in-game save"}
          >
            {label}
          </SaveChooser>
        )}
        <span className="run-sync-status">{status}</span>
        {path && (
          <SaveChooser className="button-link run-sync-other" hint={hint} onPicked={review} onError={setError} title="Sync from a different save file">
            {missing ? "Find it…" : "Other file…"}
          </SaveChooser>
        )}
        {lastSync &&
          (confirmingUndo ? (
            <span className="run-sync-undo-confirm" role="alert">
              Undo the sync of {formatSyncTime(lastSync.at)} ({lastSync.summary.toLowerCase()})? Anything logged since goes too.
              <button
                className="button-small"
                onClick={() => {
                  onChange(undoLastSync(run));
                  setConfirmingUndo(false);
                }}
              >
                Undo
              </button>
              <button className="button-link" onClick={() => setConfirmingUndo(false)}>
                Cancel
              </button>
            </span>
          ) : (
            <button
              className="button-link run-sync-undo"
              onClick={() => setConfirmingUndo(true)}
              title={run.syncHistory!.map((h) => `${formatSyncTime(h.at)}: ${h.summary}`).reverse().join("\n")}
            >
              Undo last sync
            </button>
          ))}
      </div>
      {error && (
        <p className="save-error run-sync-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
