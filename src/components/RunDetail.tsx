import { useEffect, useState, type ChangeEvent } from "react";
import { imageFileToDataUrl, loadArt, removeArt, saveArt } from "../art";
import { findGame } from "../data/games";
import { formatDate, runGameLabel, STATUS_LABELS } from "../labels";
import type { Encounter, Run, RunStatus } from "../types";
import { Backdrop } from "./Backdrop";
import { BoxView } from "./BoxView";
import { EncounterForm } from "./EncounterForm";
import { EncounterTable } from "./EncounterTable";
import { GameBadge } from "./GameBadge";
import { RunStats } from "./RunStats";

interface RunDetailProps {
  run: Run;
  /** Called with a changed copy of the run; the parent replaces the old one. */
  onChange: (run: Run) => void;
  onBack: () => void;
}

const STATUSES: RunStatus[] = ["active", "won", "failed", "abandoned"];

/** Which part of the run screen is showing. */
type View = "overview" | "new-encounter" | "box";

/** The screen for a single run: progress at the top, then encounters, the encounter form or the box. */
export function RunDetail({ run, onChange, onBack }: RunDetailProps) {
  const game = findGame(run.gameId);
  const [view, setView] = useState<View>("overview");
  const [artUrl, setArtUrl] = useState<string | null>(null);
  const [artError, setArtError] = useState<string | null>(null);

  // Load this game's artwork whenever the game changes.
  useEffect(() => {
    let cancelled = false; // ignore a slow answer that arrives after we've moved on
    loadArt(run.gameId)
      .then((url) => !cancelled && setArtUrl(url))
      .catch(() => !cancelled && setArtUrl(null));
    return () => {
      cancelled = true;
    };
  }, [run.gameId]);

  async function handleArtPicked(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so picking the same file again still triggers a change
    if (!file) return;
    try {
      const url = await imageFileToDataUrl(file);
      await saveArt(run.gameId, url);
      setArtUrl(url);
      setArtError(null);
    } catch (error) {
      setArtError(`Couldn't use that image: ${error}`);
    }
  }

  async function handleArtRemoved() {
    await removeArt(run.gameId).catch(() => {});
    setArtUrl(null);
  }

  function setEncounters(encounters: Encounter[]) {
    onChange({ ...run, encounters });
  }

  function addEncounter(encounter: Encounter) {
    // Catches always start in the box; the player picks the party themselves.
    const added = encounter.outcome === "caught" ? { ...encounter, status: "box" as const } : encounter;
    setEncounters([...run.encounters, added]);
    setView("overview");
  }

  let content;
  if (view === "box") {
    content = <BoxView encounters={run.encounters} onChange={setEncounters} onBack={() => setView("overview")} />;
  } else if (view === "new-encounter") {
    content = (
      <section>
        <h3 className="section-title">New encounter</h3>
        <EncounterForm
          usedLocations={run.encounters.map((e) => e.location)}
          onAdd={addEncounter}
          onCancel={() => setView("overview")}
        />
      </section>
    );
  } else {
    const caughtCount = run.encounters.filter((e) => e.outcome === "caught").length;
    content = (
      <section>
        <div className="section-header">
          <h3 className="section-title">
            Encounters · {run.encounters.length} recorded, {caughtCount} caught
          </h3>
          <button className="button-primary" onClick={() => setView("new-encounter")}>
            New encounter
          </button>
        </div>
        <EncounterTable
          encounters={run.encounters}
          onRemove={(id) => setEncounters(run.encounters.filter((e) => e.id !== id))}
        />
      </section>
    );
  }

  return (
    <div className="run-detail">
      <Backdrop game={game} artUrl={artUrl} />

      <button className="button-link" onClick={onBack}>
        ← All runs
      </button>

      <header className="run-detail-header">
        {game && <GameBadge game={game} />}
        <div className="run-info">
          <h2>{run.name}</h2>
          <p className="run-meta">
            Pokémon {runGameLabel(run)}
            {game && ` · ${game.region}`} · started {formatDate(run.startedOn)}
          </p>
          {run.rules && <p className="run-rules">{run.rules}</p>}
          <div className="art-controls">
            {/* A <label> wrapping a hidden file input: clicking the text opens the file picker. */}
            <label className="button-link">
              {artUrl ? "Change background" : "Set background image"}
              <input type="file" accept="image/*" onChange={handleArtPicked} hidden />
            </label>
            {artUrl && (
              <button className="button-link" onClick={handleArtRemoved}>
                Remove
              </button>
            )}
          </div>
          {artError && <p className="warning">{artError}</p>}
        </div>
        <label className="field field-status">
          <span>Status</span>
          <select value={run.status} onChange={(e) => onChange({ ...run, status: e.target.value as RunStatus })}>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>
      </header>

      <RunStats run={run} onBadgesChange={(badges) => onChange({ ...run, badges })} onOpenBox={() => setView("box")} />

      {content}
    </div>
  );
}
