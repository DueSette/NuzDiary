import { findGame, GAMES } from "../data/games";
import { findHack } from "../data/hacks";
import { difficultySuffix, formatDate, runGameLabel } from "../labels";
import { StatusBadge } from "./StatusBadge";
import { caughtPokemon, deadPokemon } from "../party";
import type { Run } from "../types";
import { GameBadge } from "./GameBadge";

interface RunListProps {
  runs: Run[];
  /** Which game the list is narrowed to (see `gameKey`), or null for all runs. */
  filter: string | null;
  onFilterChange: (filter: string | null) => void;
  /** Called with a run's id when its card is clicked. */
  onSelect: (runId: string) => void;
}

/**
 * Groups runs by game, ROM hack *and* variant, so "Emerald Kaizo" and plain "Emerald" are separate.
 * The variant is compared ignoring case and spaces at the ends.
 */
function gameKey(run: Run): string {
  return `${run.gameId}|${run.hackId ?? ""}|${(run.variant ?? "").trim().toLowerCase()}`;
}

/** Filter chips (one per game played) above the runs, newest first. */
export function RunList({ runs, filter, onFilterChange, onSelect }: RunListProps) {
  if (runs.length === 0) {
    return <p className="empty-state">No runs yet. Start your first Nuzlocke!</p>;
  }

  // One chip per game + variant, in the same order as the game list, with a run count.
  const groups = new Map<string, { label: string; color: string; count: number; order: number }>();
  for (const run of runs) {
    const key = gameKey(run);
    const existing = groups.get(key);
    if (existing) {
      existing.count++;
    } else {
      groups.set(key, {
        label: runGameLabel(run),
        color: findHack(run.hackId)?.color ?? findGame(run.gameId)?.color ?? "#888888",
        count: 1,
        order: GAMES.findIndex((g) => g.id === run.gameId),
      });
    }
  }
  const chips = [...groups.entries()].sort(
    ([, a], [, b]) => a.order - b.order || a.label.localeCompare(b.label),
  );

  // A filter for a game that no longer has runs shows everything instead of nothing.
  const activeFilter = filter !== null && groups.has(filter) ? filter : null;
  const shown = runs
    .filter((run) => activeFilter === null || gameKey(run) === activeFilter)
    .sort((a, b) => b.startedOn.localeCompare(a.startedOn)); // "YYYY-MM-DD" sorts correctly as text

  return (
    <>
      <div className="filter-chips">
        <button className={`chip ${activeFilter === null ? "selected" : ""}`} onClick={() => onFilterChange(null)}>
          All games · {runs.length}
        </button>
        {chips.map(([key, chip]) => (
          <button
            key={key}
            className={`chip ${activeFilter === key ? "selected" : ""}`}
            onClick={() => onFilterChange(key)}
          >
            <span className="chip-dot" style={{ backgroundColor: chip.color }} />
            {chip.label} · {chip.count}
          </button>
        ))}
      </div>

      <ul className="run-list">
        {shown.map((run) => {
          const game = findGame(run.gameId);
          const caught = caughtPokemon(run.encounters).length;
          const dead = deadPokemon(run.encounters).length;
          return (
            <li key={run.id}>
              <button className={`run-card run-card-${run.status}`} onClick={() => onSelect(run.id)}>
                {game && <GameBadge game={game} hack={findHack(run.hackId)} />}
                <div className="run-info">
                  <h3>{run.name}</h3>
                  <p className="run-meta">
                    Pokémon {runGameLabel(run)}{difficultySuffix(run)} · started {formatDate(run.startedOn)}
                  </p>
                  <p className="run-meta">
                    {run.badges ?? 0} badges · {caught} caught
                    {dead > 0 && ` · ${dead} dead`}
                  </p>
                </div>
                <StatusBadge status={run.status} />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
