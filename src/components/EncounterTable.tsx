import type { CSSProperties } from "react";
import { TYPE_COLORS, typesOf } from "../data/pokemonTypes";
import { OUTCOME_LABELS } from "../labels";
import { pokemonStatus, type Encounter } from "../types";
import { SpeciesLink } from "./PokemonInfo";
import { Sprite } from "./Sprite";

interface EncounterTableProps {
  encounters: Encounter[];
  onRemove: (encounterId: string) => void;
  /** Opens the New Encounter page, from the "+" row at the end of the list. */
  onAdd: () => void;
}

/** Lists a run's encounters, one row per area, each tinted with its Pokémon's type colours. */
export function EncounterTable({ encounters, onRemove, onAdd }: EncounterTableProps) {
  return (
    <div className="encounter-list">
      {encounters.length > 0 && (
        <div className="encounter-row encounter-row-header" aria-hidden>
          <span>Location</span>
          <span>Pokémon</span>
          <span>Level</span>
          <span>Outcome</span>
          <span />
        </div>
      )}
      {encounters.map((encounter) => {
        const [primary, secondary] = typesOf(encounter.species);
        // The row's CSS reads these variables to draw its glow; see .encounter-row in App.css.
        const style = {
          "--type-1": TYPE_COLORS[primary] ?? "transparent",
          "--type-2": TYPE_COLORS[secondary ?? primary] ?? "transparent",
        } as CSSProperties;
        const isDead = encounter.outcome === "caught" && pokemonStatus(encounter) === "dead";
        return (
          <div key={encounter.id} className={`encounter-row outcome-row-${encounter.outcome}`} style={style}>
            <span className="encounter-location">{encounter.location}</span>
            <span className="encounter-species">
              <Sprite species={encounter.species} size={32} />
              <SpeciesLink species={encounter.species} />
              {encounter.nickname && <span className="nickname"> “{encounter.nickname}”</span>}
            </span>
            <span>{encounter.level ?? "–"}</span>
            <span>
              <span className={`outcome-pill outcome-${encounter.outcome}`}>{OUTCOME_LABELS[encounter.outcome]}</span>
              {isDead && <span className="outcome-pill outcome-dead">Dead</span>}
            </span>
            <button
              className="button-icon"
              onClick={() => onRemove(encounter.id)}
              title="Remove encounter"
              aria-label={`Remove encounter on ${encounter.location}`}
            >
              ✕
            </button>
          </div>
        );
      })}
      <button className="encounter-add-row" onClick={onAdd} title="New encounter">
        {encounters.length === 0 ? "+ Record your first encounter" : "+"}
      </button>
    </div>
  );
}
