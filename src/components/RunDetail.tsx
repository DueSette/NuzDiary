import { findGame } from "../data/games";
import { formatDate, STATUS_LABELS } from "../labels";
import type { Encounter, Run, RunStatus } from "../types";
import { EncounterForm } from "./EncounterForm";
import { EncounterTable } from "./EncounterTable";
import { GameBadge } from "./GameBadge";

interface RunDetailProps {
  run: Run;
  /** Called with a changed copy of the run; the parent replaces the old one. */
  onChange: (run: Run) => void;
  onBack: () => void;
}

const STATUSES: RunStatus[] = ["active", "won", "failed", "abandoned"];

/** The screen for a single run: its details, status and encounters. */
export function RunDetail({ run, onChange, onBack }: RunDetailProps) {
  const game = findGame(run.gameId);
  const caughtCount = run.encounters.filter((e) => e.outcome === "caught").length;

  // Each update builds a new Run object with `...run` (copy every field) and overrides one field.
  function addEncounter(encounter: Encounter) {
    onChange({ ...run, encounters: [...run.encounters, encounter] });
  }

  function removeEncounter(encounterId: string) {
    onChange({ ...run, encounters: run.encounters.filter((e) => e.id !== encounterId) });
  }

  function setStatus(status: RunStatus) {
    onChange({ ...run, status });
  }

  return (
    <div className="run-detail">
      <button className="button-link" onClick={onBack}>
        ← All runs
      </button>

      <header className="run-detail-header">
        {game && <GameBadge game={game} />}
        <div className="run-info">
          <h2>{run.name}</h2>
          <p className="run-meta">
            {game ? `Pokémon ${game.name} · ${game.region}` : "Unknown game"} · started{" "}
            {formatDate(run.startedOn)}
          </p>
          {run.rules && <p className="run-rules">{run.rules}</p>}
        </div>
        <label className="field field-status">
          <span>Status</span>
          <select value={run.status} onChange={(e) => setStatus(e.target.value as RunStatus)}>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>
      </header>

      <section>
        <h3 className="section-title">Record an encounter</h3>
        <EncounterForm usedLocations={run.encounters.map((e) => e.location)} onAdd={addEncounter} />
      </section>

      <section>
        <h3 className="section-title">
          Encounters · {run.encounters.length} recorded, {caughtCount} caught
        </h3>
        <EncounterTable encounters={run.encounters} onRemove={removeEncounter} />
      </section>
    </div>
  );
}
