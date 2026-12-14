import { alivePokemon, caughtPokemon, companionOf, deadPokemon } from "../party";
import type { Death, Run } from "../types";
import { Companion } from "./Companion";
import { TrainerSprite } from "./TrainerSprite";

interface RunStatsProps {
  run: Run;
  /** The next unbeaten milestone and its strongest Pokémon's level, e.g. "Lv. 19" or "Your Lv. +2". */
  next?: { name: string; ace: string; sprites: string[] };
  /** The game's generation, for the evolutions the companion can pick */
  generation?: number;
  onChooseCompanion: (pokemonId: string) => void;
  onEvolve: (pokemonId: string, species: string) => void;
  onDie: (pokemonId: string, death: Death) => void;
  onRevive: (pokemonId: string) => void;
  /** Opens the Team page: party, box and type matchups */
  onOpenTeam: () => void;
}

/** The player's current progress: their companion, the next battle and catch/death counts. */
export function RunStats({ run, next, generation, onChooseCompanion, onEvolve, onDie, onRevive, onOpenTeam }: RunStatsProps) {
  const caught = caughtPokemon(run.encounters);
  const dead = deadPokemon(run.encounters).length;

  return (
    <div className="run-stats">
      <Companion
        companion={companionOf(run.encounters, run.companionId)}
        caught={caught}
        generation={generation}
        status={run.status}
        progress={{ caught: caught.length, defeated: run.defeated?.length ?? 0, dead }}
        onChoose={onChooseCompanion}
        onEvolve={onEvolve}
        onDie={onDie}
        onRevive={onRevive}
      />

      {next && (
        <div className="stat-block stat-next" title="The highest level on their team">
          <span className="stat-label">Next battle</span>
          <span className="stat-next-trainer">
            <TrainerSprite sprites={next.sprites} name={next.name} size={46} />
            <strong>{next.name}</strong>
          </span>
          {/* "Ace Lv. 19", or just "Your Lv. +2" for a team that scales with the player */}
          <span className="stat-cap">{next.ace.startsWith("Lv.") ? `Ace ${next.ace}` : next.ace}</span>
        </div>
      )}

      <div className="stat-block stat-counts">
        <span className="stat-label">Alive</span>
        <strong>{alivePokemon(run.encounters).length}</strong>
        <span className="stat-label">Caught</span>
        <strong>{caught.length}</strong>
        <span className="stat-label">Dead</span>
        <strong>{dead}</strong>
        <button className="button-small stat-team" onClick={onOpenTeam} title="Your party and box, and their type matchups">
          Team &amp; matchups →
        </button>
      </div>
    </div>
  );
}
