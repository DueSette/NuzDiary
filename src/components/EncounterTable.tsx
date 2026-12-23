import { caughtKey, justHappened } from "../celebrations";
import { useState, type CSSProperties } from "react";
import { evolutionsOf } from "../data/evolutions";
import { speciesUpTo } from "../data/encounterData";
import { TYPE_COLORS, typesOf } from "../data/pokemonTypes";
import { OUTCOME_LABELS } from "../labels";
import { pokemonStatus, type Death, type Encounter } from "../types";
import { DeathForm } from "./DeathForm";
import { EvolvePicker } from "./EvolvePicker";
import { SpeciesLink } from "./PokemonInfo";
import { Sprite } from "./Sprite";

interface EncounterTableProps {
  encounters: Encounter[];
  onRemove: (encounterId: string) => void;
  /** The game's generation, so Evolve only offers species that exist there */
  generation?: number;
  /** Evolutions are randomized: Evolve takes any species */
  evolvesToAny?: boolean;
  onEvolve: (encounterId: string, species: string) => void;
  onDie: (encounterId: string, death: Death) => void;
  onRevive: (encounterId: string) => void;
  /** Opens the New Encounter page, from the "+" row at the end of the list. */
  onAdd: () => void;
}

/** Lists a run's encounters, one row per area, each tinted with its Pokémon's type colours. */
export function EncounterTable({ encounters, onRemove, onAdd, generation, evolvesToAny, onEvolve, onDie, onRevive }: EncounterTableProps) {
  // The row whose Evolve or Died panel is open, if any.
  const [editing, setEditing] = useState<{ id: string; mode: "evolve" | "die" } | null>(null);
  const toggle = (id: string, mode: "evolve" | "die") =>
    setEditing(editing?.id === id && editing.mode === mode ? null : { id, mode });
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
        const isAlive = encounter.outcome === "caught" && !isDead;
        const evolutions = isAlive ? evolutionsOf(encounter.species, generation) : [];
        const open = editing?.id === encounter.id ? editing.mode : null;
        return (
          <div key={encounter.id} className="encounter-entry">
            <div className={`encounter-row outcome-row-${encounter.outcome}`} style={style}>
              <span className="encounter-location">{encounter.location}</span>
              <span className="encounter-species">
                <span className={encounter.outcome === "caught" && justHappened(caughtKey(encounter.id)) ? "just-caught" : undefined} data-transfer-target={encounter.id}>
                  <Sprite species={encounter.species} size={54} />
                </span>
                <SpeciesLink species={encounter.species} />
                {encounter.nickname && <span className="nickname"> “{encounter.nickname}”</span>}
              </span>
              <span>{encounter.level ?? "–"}</span>
              <span className="encounter-outcome">
                <span className={`outcome-pill outcome-${encounter.outcome}`}>{OUTCOME_LABELS[encounter.outcome]}</span>
                {isDead && <span className="outcome-pill outcome-dead">Dead</span>}
                {isAlive && (evolvesToAny || evolutions.length > 0) && (
                  <button
                    className="button-small"
                    onClick={() => toggle(encounter.id, "evolve")}
                    aria-expanded={open === "evolve"}
                  >
                    Evolve
                  </button>
                )}
                {isAlive && (
                  <button
                    className="button-small button-small-danger"
                    onClick={() => toggle(encounter.id, "die")}
                    aria-expanded={open === "die"}
                  >
                    Died
                  </button>
                )}
                {isDead && (
                  <button className="button-small" onClick={() => onRevive(encounter.id)} title="Undo: it didn't die">
                    Undo
                  </button>
                )}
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
            {open === "evolve" && (
              <div className="encounter-panel">
                <span className="stat-label">{encounter.nickname ?? encounter.species} evolved into</span>
                <EvolvePicker
                  options={evolvesToAny ? null : evolutions}
                  speciesOptions={speciesUpTo(generation)}
                  spriteSize={68}
                  onPick={(species) => {
                    onEvolve(encounter.id, species);
                    setEditing(null);
                  }}
                />
              </div>
            )}
            {open === "die" && (
              <div className="encounter-panel">
                <DeathForm
                  defaultLevel={encounter.level}
                  onConfirm={(death) => {
                    onDie(encounter.id, death);
                    setEditing(null);
                  }}
                  onCancel={() => setEditing(null)}
                />
              </div>
            )}
          </div>
        );
      })}
      <button className="encounter-add-row" onClick={onAdd} title="New encounter">
        {encounters.length === 0 ? "+ Record your first encounter" : "+"}
      </button>
    </div>
  );
}
