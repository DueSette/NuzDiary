import { OUTCOME_LABELS } from "../labels";
import { pokemonStatus, type Encounter } from "../types";

interface EncounterTableProps {
  encounters: Encounter[];
  onRemove: (encounterId: string) => void;
}

/** Lists a run's encounters, one row per location. */
export function EncounterTable({ encounters, onRemove }: EncounterTableProps) {
  if (encounters.length === 0) {
    return <p className="empty-state">No encounters yet. Record the first one above.</p>;
  }

  return (
    <table className="encounter-table">
      <thead>
        <tr>
          <th>Location</th>
          <th>Pokémon</th>
          <th>Level</th>
          <th>Outcome</th>
          <th aria-label="Actions" />
        </tr>
      </thead>
      <tbody>
        {encounters.map((encounter) => (
          <tr key={encounter.id}>
            <td>{encounter.location}</td>
            <td>
              {encounter.species}
              {encounter.nickname && <span className="nickname"> “{encounter.nickname}”</span>}
            </td>
            <td>{encounter.level ?? "–"}</td>
            <td>
              <span className={`outcome-pill outcome-${encounter.outcome}`}>
                {OUTCOME_LABELS[encounter.outcome]}
              </span>
              {encounter.outcome === "caught" && pokemonStatus(encounter) === "dead" && (
                <span className="outcome-pill outcome-dead">Dead</span>
              )}
            </td>
            <td className="cell-actions">
              <button
                className="button-icon"
                onClick={() => onRemove(encounter.id)}
                title="Remove encounter"
                aria-label={`Remove encounter on ${encounter.location}`}
              >
                ✕
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
