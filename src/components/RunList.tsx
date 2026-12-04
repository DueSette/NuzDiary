import { findGame } from "../data/games";
import { formatDate, STATUS_LABELS } from "../labels";
import type { Run } from "../types";
import { GameBadge } from "./GameBadge";

interface RunListProps {
  runs: Run[];
  /** Called with a run's id when its card is clicked. */
  onSelect: (runId: string) => void;
}

/** Shows every run as a clickable card, or a hint when there are none yet. */
export function RunList({ runs, onSelect }: RunListProps) {
  if (runs.length === 0) {
    return <p className="empty-state">No runs yet. Start your first Nuzlocke!</p>;
  }

  return (
    <ul className="run-list">
      {runs.map((run) => {
        const game = findGame(run.gameId);
        const caught = run.encounters.filter((e) => e.outcome === "caught").length;
        return (
          // `key` lets React tell list items apart when the list changes.
          <li key={run.id}>
            <button className="run-card" onClick={() => onSelect(run.id)}>
              {game && <GameBadge game={game} />}
              <div className="run-info">
                <h3>{run.name}</h3>
                <p className="run-meta">
                  {game ? `Pokémon ${game.name}` : "Unknown game"} · started {formatDate(run.startedOn)}
                </p>
                <p className="run-meta">
                  {run.encounters.length} encounters · {caught} caught
                </p>
              </div>
              <span className={`status-pill status-${run.status}`}>{STATUS_LABELS[run.status]}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
