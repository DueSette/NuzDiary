import { useEffect, useState, type CSSProperties } from "react";
import { useMascotArt } from "../artwork";
import { findGame } from "../data/games";
import { findHack } from "../data/hacks";
import { randomizedIn, randomizedMilestones } from "../data/randomizer";
import { aceLabel, levelsOf, loadMilestones, milestoneName, milestonesFor, milestoneSprites, starterType, teamFor, type Milestone } from "../data/milestones";
import { difficultySuffix, formatUpdated, runGameLabel } from "../labels";
import { lastUpdated } from "../runOrder";
import { alivePokemon, caughtPokemon, companionOf, deadPokemon } from "../party";
import type { Run } from "../types";
import { GameBadge } from "./GameBadge";
import { ItemIcon } from "./ItemIcon";
import { Sprite } from "./Sprite";
import { StatusBadge } from "./StatusBadge";
import { TrainerSprite } from "./TrainerSprite";
import { BadgePips, daysSince, runFlavor } from "./RunList";

interface RunHeroProps {
  run: Run;
  onOpen: () => void;
}

/**
 * The home page's big card for the latest run: a glow in its game's colour slowly drifting behind it,
 * the game's mascot, the companion, and how far the run has got. Clicking it opens the run.
 */
export function RunHero({ run, onOpen }: RunHeroProps) {
  const game = findGame(run.gameId);
  const hack = findHack(run.hackId);
  const mascot = useMascotArt(run.gameId, hack);
  const companion = companionOf(run.encounters, run.companionId);
  const caught = caughtPokemon(run.encounters).length;
  const alive = alivePokemon(run.encounters).length;
  const dead = deadPokemon(run.encounters).length;

  // The major battles, for the next one and the progress bar (loaded like on the run page).
  const [milestones, setMilestones] = useState<Milestone[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadMilestones(hack?.id ?? run.gameId, run.difficulty).then((data) => {
      if (!cancelled) setMilestones(data ? randomizedMilestones(milestonesFor(data.milestones, run.playingAs), randomizedIn(run)) : null);
    });
    return () => {
      cancelled = true;
    };
  }, [hack?.id, run.gameId, run.playingAs, run.difficulty, run.randomized]);
  const defeated = run.defeated ?? [];
  const next = milestones?.find((m) => !defeated.includes(m.id));
  const beaten = milestones?.filter((m) => defeated.includes(m.id)).length ?? 0;
  const starter = randomizedIn(run).has("starters") ? undefined : starterType(run.encounters, run.hackId);

  const style = {
    "--game-color": hack?.color ?? game?.color ?? "var(--accent)",
    ...(mascot && { "--mascot": `url("${mascot}")` }),
  } as CSSProperties;

  return (
    <button className={`run-hero run-hero-${run.status}`} style={style} onClick={onOpen}>
      <span className="run-hero-map" aria-hidden />
      <span className="run-hero-mascot" aria-hidden />
      <span className="run-hero-shade" aria-hidden />

      <span className="run-hero-body">
        <span className="run-hero-kicker">
          {run.status === "active" ? "Continue your journey" : "Your latest run"}
        </span>
        <span className="run-hero-title">
          {game && <GameBadge game={game} hack={hack} randomized={!!run.randomized} />}
          <span>
            <StatusBadge status={run.status} size="large" />
            <strong className="run-hero-name">{run.name}</strong>
            <span className="run-hero-meta">
              Pokémon {runGameLabel(run)}{difficultySuffix(run)} · {hack?.region ?? game?.region} · day {daysSince(run.startedOn) + 1} · updated {formatUpdated(lastUpdated(run))}
            </span>
          </span>
        </span>

        <span className="run-hero-flavor">{runFlavor(run)}</span>

        <span className="run-hero-stats">
          <span className="hero-stat">
            <ItemIcon item="Poké Ball" size={22} />
            <strong>{caught}</strong> caught
          </span>
          <span className="hero-stat">
            <span className="hero-stat-icon alive" aria-hidden>♥</span>
            <strong>{alive}</strong> alive
          </span>
          <span className="hero-stat">
            <span className="hero-stat-icon dead" aria-hidden>✝</span>
            <strong>{dead}</strong> fallen
          </span>
          <BadgePips count={run.badges ?? 0} />
        </span>

        {milestones && milestones.length > 0 && (
          <span className="run-hero-progress">
            <span className="hero-progress-bar">
              <span style={{ width: `${(beaten / milestones.length) * 100}%` }} />
            </span>
            <span className="hero-progress-label">
              {beaten}/{milestones.length} battles
            </span>
          </span>
        )}

        <span className="run-hero-footer">
          {next && run.status === "active" && (
            <span className="run-hero-next">
              <TrainerSprite sprites={milestoneSprites(next, run.playingAs)} name={milestoneName(next, run.playingAs)} size={52} />
              <span>
                <small>Next battle</small>
                <strong>{milestoneName(next, run.playingAs)}</strong>
                <small>{aceLabel(levelsOf(next, teamFor(next, starter, run.playingAs)))}</small>
              </span>
            </span>
          )}
          <span className="run-hero-cta">Open run →</span>
        </span>
      </span>

      {companion && (
        <span className="run-hero-companion" title={`${companion.nickname ?? companion.species}, your companion`}>
          <span className="run-hero-companion-sprite">
            <Sprite species={companion.species} size={112} />
          </span>
          <span className="run-hero-companion-name">{companion.nickname ?? companion.species}</span>
        </span>
      )}
    </button>
  );
}
