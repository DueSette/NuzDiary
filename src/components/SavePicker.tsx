import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { canWatchSaves, chooseSave, readSaveAt, readSaveFile, type PickedSave } from "../saveFiles";
import type { SaveData, SaveHint } from "../saves/types";
import { allSavePokemon, saveGameLabel } from "../sync";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

interface SaveChooserProps {
  /** The run's game and hack: see parseSave */
  hint?: SaveHint;
  onPicked: (picked: PickedSave) => void;
  onError: (message: string) => void;
  className?: string;
  title?: string;
  children: ReactNode;
}

/**
 * Opens the file picker (Finder on a Mac) for a save. In the desktop app that's the system's
 * file dialog, which gives the file's path so it can be watched; in the browser, a file input.
 */
export function SaveChooser({ hint, onPicked, onError, className, title, children }: SaveChooserProps) {
  if (canWatchSaves) {
    return (
      <button
        type="button"
        className={className}
        title={title}
        onClick={() =>
          chooseSave(hint)
            .then((picked) => picked && onPicked(picked))
            .catch((e) => onError(message(e)))
        }
      >
        {children}
      </button>
    );
  }
  return (
    <label className={className} title={title}>
      {children}
      <input
        type="file"
        // No file-type filter: the 3DS games' decrypted save is just called "main"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // so picking the same file again still counts
          if (file) readSaveFile(file, hint).then(onPicked, (e) => onError(message(e)));
        }}
      />
    </label>
  );
}

/**
 * Desktop app: files dropped on the window. The app's webview takes drops itself and gives
 * their paths, so the page never sees an HTML drop. Calls back with the hover state and the path.
 */
function useWindowDrops(onHover: (over: boolean) => void, onDrop: (path: string) => void) {
  useEffect(() => {
    if (!canWatchSaves) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    import("@tauri-apps/api/webview").then(({ getCurrentWebview }) =>
      getCurrentWebview()
        .onDragDropEvent(({ payload }) => {
          if (payload.type === "over" || payload.type === "enter") onHover(true);
          else if (payload.type === "leave") onHover(false);
          else if (payload.type === "drop") {
            onHover(false);
            if (payload.paths[0]) onDrop(payload.paths[0]);
          }
        })
        .then((unlisten) => (cancelled ? unlisten() : (stop = unlisten))),
    );
    return () => {
      cancelled = true;
      stop?.();
    };
    // Subscribed once; the callbacks only set state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** "Ultra Sun/Ultra Moon · Elio · ID 123456" and what's in it */
export function SaveSummary({ save }: { save: SaveData }) {
  const boxed = save.boxes.flat().length;
  const time = save.playTime && `${save.playTime.hours}:${String(save.playTime.minutes).padStart(2, "0")} played`;
  const badges = save.badges.filter(Boolean).length;
  return (
    <span className="save-summary">
      <strong>
        {saveGameLabel(save)} · {save.trainer.name || "Unnamed trainer"}
      </strong>
      <small>
        ID {save.trainer.id} · {save.party.length} in the party, {boxed} in boxes
        {save.badges.length > 0 && ` · ${badges} badge${badges === 1 ? "" : "s"}`}
        {time && ` · ${time}`}
        {save.unidentified ? ` · ${save.unidentified} not identified` : ""}
      </small>
    </span>
  );
}

interface SavePickerProps {
  /** The game and hack picked on the page: see parseSave */
  hint: SaveHint;
  /** The save picked so far */
  picked: PickedSave | null;
  onPick: (picked: PickedSave | null) => void;
  /** Shown under a picked save, e.g. that it's from another game */
  warning?: string | null;
  /** A button under the warning that fixes it, e.g. switching to the game the save is from */
  fix?: { label: string; onClick: () => void };
}

/**
 * The New Run page's save field: a big target that opens the file picker (or takes a dropped
 * file), then shows what it read so the player knows the file works.
 */
export function SavePicker({ hint, picked, onPick, warning, fix }: SavePickerProps) {
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  // The drop listener is set up once, so it reads the game from here
  const hintRef = useRef(hint);
  hintRef.current = hint;

  function accept(next: PickedSave) {
    setError(null);
    onPick(next);
  }
  function reject(text: string) {
    setError(text);
    onPick(null);
  }
  useWindowDrops(setDragging, (path) => readSaveAt(path, hintRef.current).then(accept, (e) => reject(message(e))));

  // Browser: an HTML drop gives the file itself
  const dropProps = {
    onDragOver: (event: DragEvent) => {
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: () => setDragging(false),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setDragging(false);
      const file = event.dataTransfer.files[0];
      if (file) readSaveFile(file, hint).then(accept, (e) => reject(message(e)));
    },
  };

  if (picked) {
    const count = allSavePokemon(picked.save).length;
    return (
      <div className={`save-picked ${warning ? "save-picked-warning" : ""}`} {...dropProps}>
        <span className="save-picked-icon" aria-hidden>
          {warning ? "!" : "✓"}
        </span>
        <span className="save-picked-text">
          <SaveSummary save={picked.save} />
          <small className="save-file-name" title={picked.path}>
            {picked.fileName}
          </small>
          {warning ? (
            <span className="warning">
              {warning}
              {fix && (
                <button type="button" className="button-small save-fix" onClick={fix.onClick}>
                  {fix.label}
                </button>
              )}
            </span>
          ) : (
            <span className="save-picked-note">
              {count > 0
                ? `Read fine. You'll review its ${count} Pokémon once the run starts.`
                : "Read fine. Sync it again from the run's page as you play."}
              {canWatchSaves && " NuzDiary will notice when you save in-game."}
            </span>
          )}
        </span>
        <span className="save-picked-actions">
          <SaveChooser className="button-small" hint={hint} onPicked={accept} onError={reject}>
            Change
          </SaveChooser>
          <button type="button" className="button-link" onClick={() => onPick(null)}>
            Remove
          </button>
        </span>
      </div>
    );
  }

  return (
    <>
      <SaveChooser className={`save-drop ${dragging ? "dragging" : ""} ${error ? "save-drop-error" : ""}`} hint={hint} onPicked={accept} onError={reject}>
        <span className="save-drop-target" {...dropProps}>
          <span className="save-drop-icon" aria-hidden>
            ⤓
          </span>
          <strong>Choose your save file</strong>
          <small>or drop it here · .sav, .srm, .dsv, or the 3DS games' decrypted main file</small>
        </span>
      </SaveChooser>
      {error && (
        <p className="save-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
