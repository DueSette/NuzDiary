import { caughtPokemon, deadPokemon, partySlots } from "../party";
import type { Run } from "../types";
import { Sprite } from "./Sprite";
import { TrainerSprite } from "./TrainerSprite";

interface RunStatsProps {
  run: Run;
  /** The next unbeaten milestone and its strongest Pokémon's level. */
  next?: { name: string; level: number; sprites: string[] };
  /** Opens the box screen, where the party is managed. */
  onOpenBox: () => void;
}

/** The player's current progress: party, next battle and catch/death counts. */
export function RunStats({ run, next, onOpenBox }: RunStatsProps) {
  const slots = partySlots(run.encounters);
  const caught = caughtPokemon(run.encounters).length;
  const dead = deadPokemon(run.encounters).length;

  return (
    <div className="run-stats">
      <button className="stat-block stat-party" onClick={onOpenBox} title="Open the box to manage your party">
        <span className="stat-label">Party · open box →</span>
        <div className="party-mini">
          {slots.map((pokemon, index) => (
            <span key={index} className={`party-mini-slot ${pokemon ? "filled" : ""}`}>
              {pokemon && <Sprite species={pokemon.species} size={36} />}
              <span className="party-mini-name">{pokemon ? (pokemon.nickname ?? pokemon.species) : "—"}</span>
            </span>
          ))}
        </div>
      </button>

      {next && (
        <div className="stat-block stat-next" title="The highest level on their team">
          <span className="stat-label">Next battle</span>
          <span className="stat-next-trainer">
            <TrainerSprite sprites={next.sprites} name={next.name} size={36} />
            <strong>{next.name}</strong>
          </span>
          <span className="stat-cap">Ace Lv. {next.level}</span>
        </div>
      )}

      <div className="stat-block stat-counts">
        <span className="stat-label">Caught</span>
        <strong>{caught}</strong>
        <span className="stat-label">Dead</span>
        <strong>{dead}</strong>
      </div>
    </div>
  );
}
