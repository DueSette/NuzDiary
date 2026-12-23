import { SpriteMosaic } from "./SpriteMosaic";
import { groupRuns, lastUpdated } from "../runOrder";
import type { CSSProperties } from "react";
import { findGame, GAMES } from "../data/games";
import { findHack } from "../data/hacks";
import { difficultySuffix, formatDate, formatUpdated, runGameLabel } from "../labels";
import { alivePokemon, caughtPokemon, companionOf, deadPokemon } from "../party";
import { pokemonStatus, type Run } from "../types";
import { GameBadge } from "./GameBadge";
import { ItemIcon } from "./ItemIcon";
import { Sprite } from "./Sprite";
import { StatusBadge } from "./StatusBadge";

interface RunListProps {
  /** The runs to list (the home page shows the latest one separately, see RunHero) */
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
  if (runs.length === 0) return null;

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
  // Live runs first, then won, then lost (abandoned too), each most recently changed first
  const sections = groupRuns(runs.filter((run) => activeFilter === null || gameKey(run) === activeFilter));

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

      {sections.map((section) => (
        <section key={section.id} className={`run-section run-section-${section.id}`}>
          <h4 className="run-section-title">
            {section.label} · {section.runs.length}
          </h4>
          <ul className="run-list">
            {section.runs.map((run) => (
              <li key={run.id}>
                <RunCard run={run} onSelect={() => onSelect(run.id)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

/** One run in the list: tinted in its game's colour, with its region's Pokémon faded in behind. */
function RunCard({ run, onSelect }: { run: Run; onSelect: () => void }) {
  const game = findGame(run.gameId);
  const hack = findHack(run.hackId);
  const caught = caughtPokemon(run.encounters).length;
  const dead = deadPokemon(run.encounters).length;
  const companion = companionOf(run.encounters, run.companionId);
  const fainted = companion ? pokemonStatus(companion) === "dead" : false;
  const style = {
    "--game-color": hack?.color ?? game?.color ?? "var(--border)",
  } as CSSProperties;

  return (
    <button className={`run-card run-card-${run.status}${companion ? " run-card-with-companion" : ""}`} style={style} onClick={onSelect}>
      <SpriteMosaic gameId={run.gameId} hackId={run.hackId} seed={run.id} className="run-card-map" />
      {game && <GameBadge game={game} hack={hack} randomized={!!run.randomized} />}
      <div className="run-info">
        <h3>{run.name}</h3>
        <p className="run-meta">
          Pokémon {runGameLabel(run)}{difficultySuffix(run)} · started {formatDate(run.startedOn)} · updated{" "}
          {formatUpdated(lastUpdated(run))}
        </p>
        <p className="run-flavor">{runFlavor(run)}</p>
        <div className="run-card-stats">
          <BadgePips count={run.badges ?? 0} />
          <span className="run-card-stat" title="Caught">
            <ItemIcon item="Poké Ball" size={16} /> {caught}
          </span>
          {dead > 0 && (
            <span className="run-card-stat run-card-dead" title="Fallen">
              ✝ {dead}
            </span>
          )}
        </div>
      </div>
      <div className="run-card-side">
        <StatusBadge status={run.status} />
        {companion && (
          <span className={`run-card-companion ${fainted ? "fainted" : ""}`} title={companion.nickname ?? companion.species}>
            <Sprite species={companion.species} size={68} />
          </span>
        )}
      </div>
    </button>
  );
}

/** Eight badge slots, filled for each badge earned. */
export function BadgePips({ count, total = 8 }: { count: number; total?: number }) {
  return (
    <span className="badge-pips" title={`${count} of ${total} badges`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`badge-pip ${i < count ? "earned" : ""}`} />
      ))}
    </span>
  );
}

/** Whole days since a "YYYY-MM-DD" date (0 on the day itself). */
export function daysSince(isoDate: string): number {
  const start = new Date(`${isoDate}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today.getTime() - start.getTime()) / 86_400_000));
}

/** A line on how the run is going, in a tone that fits its status. */
export function runFlavor(run: Run): string {
  const caught = caughtPokemon(run.encounters).length;
  const alive = alivePokemon(run.encounters).length;
  const dead = deadPokemon(run.encounters).length;
  const badges = run.badges ?? 0;
  // "Pokémon" is the same in the plural
  const plural = (n: number, word: string) =>
    `${n} ${word}${n === 1 || word === "Pokémon" ? "" : word.endsWith("ch") ? "es" : "s"}`;
  switch (run.status) {
    case "won":
      return dead > 0
        ? `Hall of Fame! ${alive} made it to the end, ${dead} remembered along the way.`
        : `Hall of Fame! A flawless run: nobody fell.`;
    case "failed":
      return `Wiped out with ${plural(badges, "badge")}. ${plural(dead, "Pokémon")} fell along the way.`;
    case "abandoned":
      return `Left behind with ${plural(badges, "badge")} and ${plural(caught, "catch")}.`;
    default:
      if (caught === 0) return "A fresh start: nothing caught yet.";
      if (dead === 0) return `${plural(caught, "catch")} so far, and nobody lost yet.`;
      return `${alive} still standing, ${dead} lost along the way.`;
  }
}
