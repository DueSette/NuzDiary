import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { canWatchSaves, readSaveAt, saveModifiedAt, type PickedSave } from "../saveFiles";
import { inclementCalcLink, openExternal, opensInInclementCalc, rememberSave, type CalcLink } from "../inclementCalc";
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
 * the player saves in-game. Once the strip is scrolled out of view, a round copy of its sync
 * button stays on the window's right edge, so syncing while playing doesn't mean scrolling up.
 */
export function RunSyncBar({ run, onChange, onReview }: RunSyncBarProps) {
  const [error, setError] = useState<string | null>(null);
  const [confirmingUndo, setConfirmingUndo] = useState(false);
  // The last calc link made, with whether the browser opened it (it may block tabs opened after a file pick)
  const [calc, setCalc] = useState<(CalcLink & { opened: boolean }) | null>(null);
  // When the linked file last changed: undefined until checked, null if it's not there
  const [modifiedAt, setModifiedAt] = useState<number | null | undefined>();
  const linked = run.save;
  const path = canWatchSaves ? linked?.path : undefined;
  const lastSync = run.syncHistory?.[run.syncHistory.length - 1];
  const hint = { game: run.gameId, hack: run.hackId };
  // Whether the strip is off screen, for the floating button
  const barRef = useRef<HTMLDivElement>(null);
  const [barHidden, setBarHidden] = useState(false);
  useEffect(() => {
    const bar = barRef.current;
    if (!bar || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setBarHidden(!entry.isIntersecting));
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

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

  // The calc needs each Pokémon's build, which only the save has: read it fresh, then open the link
  async function openCalc(picked: PickedSave) {
    setError(null);
    rememberSave(run.id, picked.save);
    const link = inclementCalcLink(run, picked.save);
    if (link.sent === 0) {
      setCalc(null);
      setError("None of this run's caught Pokémon are matched to the save yet. Sync from the save first.");
      return;
    }
    setCalc({ ...link, opened: await openExternal(link.url) });
  }
  const calcError = (e: unknown) => setError(e instanceof Error ? e.message : String(e));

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

  const floatLabel = changed ? "Review changes" : linked ? "Sync now" : "Sync from save";
  const floating =
    barHidden &&
    createPortal(
      path && !missing ? (
        <button
          className={`run-sync-float ${changed ? "run-sync-float-changed" : ""}`}
          onClick={syncLinked}
          title={`${floatLabel}: read ${linked!.fileName} again`}
          aria-label={floatLabel}
        >
          <span aria-hidden>⟳</span>
        </button>
      ) : (
        <SaveChooser
          className="run-sync-float"
          hint={hint}
          onPicked={review}
          onError={setError}
          title={linked ? `${floatLabel}: pick ${linked.fileName} again` : "Sync from your in-game save"}
        >
          <span aria-hidden>⟳</span>
        </SaveChooser>
      ),
      document.body,
    );

  return (
    <>
      {floating}
      <div ref={barRef} className={`run-sync ${changed ? "run-sync-changed" : ""}`}>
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
        {opensInInclementCalc(run) &&
          (path && !missing ? (
            <button
              className="button-link run-sync-calc"
              onClick={() => readSaveAt(path, hint).then(openCalc, calcError)}
              title="Open your Pokémon, with their moves, items, IVs and EVs, in the Inclement Emerald calculator"
            >
              Open in Inclement calc ↗
            </button>
          ) : (
            linked && (
              <SaveChooser
                className="button-link run-sync-calc"
                hint={hint}
                onPicked={openCalc}
                onError={setError}
                title={`Pick ${linked.fileName} to open your Pokémon, with their builds, in the Inclement Emerald calculator`}
              >
                Open in Inclement calc ↗
              </SaveChooser>
            )
          ))}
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
      {calc && (
        <p className="run-sync-calc-note" role="status">
          {calc.opened ? "Opened the calc with " : "Ready: "}
          {calc.sent} Pokémon
          {!calc.opened && (
            <>
              {" · "}
              <a href={calc.url} target="_blank" rel="noreferrer">
                Open the calc ↗
              </a>
            </>
          )}
          {calc.unmatched > 0 && ` · ${calc.unmatched} caught Pokémon aren't matched to the save yet, so they're left out: sync first`}
          <button className="button-link" onClick={() => setCalc(null)} aria-label="Dismiss">
            ✕
          </button>
        </p>
      )}
      {error && (
        <p className="save-error run-sync-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
