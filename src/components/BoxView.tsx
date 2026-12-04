import { useState, type DragEvent } from "react";
import { boxedPokemon, deadPokemon, moveToBox, moveToParty, moveToSlot, partySlots, recordDeath } from "../party";
import type { Encounter } from "../types";
import { POKEMON_DRAG_TYPE, PokemonCard } from "./PokemonCard";

interface BoxViewProps {
  encounters: Encounter[];
  onChange: (encounters: Encounter[]) => void;
  onBack: () => void;
}

/** Where a dragged Pokémon is currently hovering: a party slot number, or the box. */
type DropTarget = number | "box" | null;

/** Party slots on top, the box below: drag Pokémon between them, or use the buttons. */
export function BoxView({ encounters, onChange, onBack }: BoxViewProps) {
  const [hovered, setHovered] = useState<DropTarget>(null);
  const slots = partySlots(encounters);
  const box = boxedPokemon(encounters);
  const graveyard = deadPokemon(encounters);
  const partyHasRoom = slots.includes(null);

  // Props that make an element accept dropped Pokémon.
  // `onDragOver` must call preventDefault(), or the browser refuses the drop.
  function dropZone(target: Exclude<DropTarget, null>, onDropPokemon: (id: string) => void) {
    return {
      onDragOver: (event: DragEvent) => {
        if (!event.dataTransfer.types.includes(POKEMON_DRAG_TYPE)) return;
        event.preventDefault();
        setHovered(target);
      },
      onDragLeave: () => setHovered((current) => (current === target ? null : current)),
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        setHovered(null);
        const id = event.dataTransfer.getData(POKEMON_DRAG_TYPE);
        if (id) onDropPokemon(id);
      },
    };
  }

  const dieHandler = (id: string) => (death: Parameters<typeof recordDeath>[2]) =>
    onChange(recordDeath(encounters, id, death));

  return (
    <div className="box-view">
      <button className="button-link" onClick={onBack}>
        ← Back to run
      </button>

      <section>
        <h3 className="section-title">Party · {slots.filter(Boolean).length}/6</h3>
        <div className="party-slots">
          {slots.map((pokemon, index) => (
            <div
              key={index}
              className={`party-slot ${hovered === index ? "drop-hover" : ""}`}
              {...dropZone(index, (id) => onChange(moveToSlot(encounters, id, index)))}
            >
              {pokemon ? (
                <PokemonCard
                  pokemon={pokemon}
                  place="party"
                  onToBox={() => onChange(moveToBox(encounters, pokemon.id))}
                  onDie={dieHandler(pokemon.id)}
                />
              ) : (
                <span className="party-slot-empty">Empty slot</span>
              )}
            </div>
          ))}
        </div>
      </section>

      <section
        className={`box-area ${hovered === "box" ? "drop-hover" : ""}`}
        {...dropZone("box", (id) => onChange(moveToBox(encounters, id)))}
      >
        <h3 className="section-title">Box · {box.length}</h3>
        {box.length === 0 ? (
          <p className="empty-state empty-state-small">The box is empty. Drag party members here to bench them.</p>
        ) : (
          <div className="pokemon-grid">
            {box.map((pokemon) => (
              <PokemonCard
                key={pokemon.id}
                pokemon={pokemon}
                place="box"
                partyHasRoom={partyHasRoom}
                onToParty={() => onChange(moveToParty(encounters, pokemon.id))}
                onDie={dieHandler(pokemon.id)}
              />
            ))}
          </div>
        )}
      </section>

      {graveyard.length > 0 && (
        <section>
          <h3 className="section-title">Graveyard · {graveyard.length}</h3>
          <div className="pokemon-grid">
            {graveyard.map((pokemon) => (
              <PokemonCard
                key={pokemon.id}
                pokemon={pokemon}
                place="graveyard"
                onToBox={() => onChange(moveToBox(encounters, pokemon.id))}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
