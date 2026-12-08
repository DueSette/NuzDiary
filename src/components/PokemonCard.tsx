import { useState } from "react";
import { pokemonStatus, type Death, type Encounter } from "../types";
import { DeathForm } from "./DeathForm";
import { SpeciesLink } from "./PokemonInfo";
import { Sprite } from "./Sprite";

/** Drag-and-drop data type for a Pokémon's id. */
export const POKEMON_DRAG_TYPE = "application/x-nuzdiary-pokemon";

interface PokemonCardProps {
  pokemon: Encounter;
  /** Where the card is shown; decides which buttons appear. */
  place: "party" | "box" | "graveyard";
  /** False when the party is full, so "To party" is disabled. */
  partyHasRoom?: boolean;
  onToParty?: () => void;
  onToBox?: () => void;
  onDie?: (death: Death) => void;
}

/** One caught Pokémon. Living ones can be dragged, or moved with the buttons. */
export function PokemonCard({ pokemon, place, partyHasRoom, onToParty, onToBox, onDie }: PokemonCardProps) {
  const [isRecordingDeath, setIsRecordingDeath] = useState(false);
  const isDead = pokemonStatus(pokemon) === "dead";

  return (
    <div
      className={`pokemon-card pokemon-${place}`}
      draggable={!isDead && !isRecordingDeath}
      onDragStart={(event) => {
        event.dataTransfer.setData(POKEMON_DRAG_TYPE, pokemon.id);
        event.dataTransfer.effectAllowed = "move";
      }}
    >
      <Sprite species={pokemon.species} size={56} className="pokemon-card-sprite" />
      <div className="pokemon-name">
        <SpeciesLink species={pokemon.species}>
          <strong>{pokemon.nickname ?? pokemon.species}</strong>
        </SpeciesLink>
        {pokemon.nickname && <span className="pokemon-species">{pokemon.species}</span>}
      </div>
      <p className="pokemon-meta">
        {pokemon.location}
        {pokemon.level !== undefined && ` · Lv. ${pokemon.level}`}
      </p>
      {isDead && pokemon.death && (
        <p className="pokemon-meta">
          Died{pokemon.death.location && ` at ${pokemon.death.location}`}
          {pokemon.death.level !== undefined && `, Lv. ${pokemon.death.level}`}
          {pokemon.death.cause && ` · ${pokemon.death.cause}`}
        </p>
      )}

      {isRecordingDeath && onDie ? (
        <DeathForm
          defaultLevel={pokemon.level}
          onConfirm={(death) => {
            onDie(death);
            setIsRecordingDeath(false);
          }}
          onCancel={() => setIsRecordingDeath(false)}
        />
      ) : (
        <div className="pokemon-actions">
          {place === "box" && (
            <button
              className="button-small"
              onClick={onToParty}
              disabled={!partyHasRoom}
              title={partyHasRoom ? undefined : "Your party is full"}
            >
              To party
            </button>
          )}
          {place === "party" && (
            <button className="button-small" onClick={onToBox}>
              To box
            </button>
          )}
          {place !== "graveyard" && (
            <button className="button-small button-small-danger" onClick={() => setIsRecordingDeath(true)}>
              Died
            </button>
          )}
          {place === "graveyard" && (
            <button className="button-small" onClick={onToBox} title="Undo: move back to the box">
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
