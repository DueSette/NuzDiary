import { caughtPokemon, deadPokemon, partySlots } from "../party";
import { BADGE_COUNT, type Run } from "../types";

interface RunStatsProps {
  run: Run;
  onBadgesChange: (badges: number) => void;
  /** Opens the box screen, where the party is managed. */
  onOpenBox: () => void;
}

/** The player's current progress: badges, party, and catch/death counts. */
export function RunStats({ run, onBadgesChange, onOpenBox }: RunStatsProps) {
  const badges = run.badges ?? 0;
  const slots = partySlots(run.encounters);
  const caught = caughtPokemon(run.encounters).length;
  const dead = deadPokemon(run.encounters).length;

  return (
    <div className="run-stats">
      <div className="stat-block">
        <span className="stat-label">
          Badges · {badges}/{BADGE_COUNT}
        </span>
        <div className="badge-pips">
          {Array.from({ length: BADGE_COUNT }, (_, index) => {
            const earned = index < badges;
            return (
              <button
                key={index}
                className={`badge-pip ${earned ? "earned" : ""}`}
                // Clicking the last earned badge takes it back; any other sets the count.
                onClick={() => onBadgesChange(index + 1 === badges ? index : index + 1)}
                title={`Badge ${index + 1}`}
                aria-label={`Set badges to ${index + 1}`}
              />
            );
          })}
        </div>
      </div>

      <button className="stat-block stat-party" onClick={onOpenBox} title="Open the box to manage your party">
        <span className="stat-label">Party · open box →</span>
        <div className="party-mini">
          {slots.map((pokemon, index) => (
            <span key={index} className={`party-mini-slot ${pokemon ? "filled" : ""}`}>
              {pokemon ? (pokemon.nickname ?? pokemon.species) : "—"}
            </span>
          ))}
        </div>
      </button>

      <div className="stat-block stat-counts">
        <span className="stat-label">Caught</span>
        <strong>{caught}</strong>
        <span className="stat-label">Dead</span>
        <strong>{dead}</strong>
      </div>
    </div>
  );
}
