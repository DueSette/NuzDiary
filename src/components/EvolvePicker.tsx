import { useState } from "react";
import { Sprite } from "./Sprite";

interface EvolvePickerProps {
  /** What it can evolve into, as buttons; null when evolutions are randomized and it could be anything */
  options: string[] | null;
  /** Every species in the game, for typing one in */
  speciesOptions: string[];
  spriteSize: number;
  onPick: (species: string) => void;
}

/** Picks what a Pokémon evolved into: its known evolutions, or any species in a randomized game. */
export function EvolvePicker({ options, speciesOptions, spriteSize, onPick }: EvolvePickerProps) {
  const [typed, setTyped] = useState("");
  if (options) {
    return (
      <div className="picker-grid">
        {options.map((species) => (
          <button key={species} type="button" className="picker-mon" onClick={() => onPick(species)}>
            <Sprite species={species} size={spriteSize} />
            <span>{species}</span>
          </button>
        ))}
      </div>
    );
  }
  const match = speciesOptions.find((name) => name.toLowerCase() === typed.trim().toLowerCase());
  return (
    <form
      className="evolve-any"
      onSubmit={(event) => {
        event.preventDefault();
        if (match) onPick(match);
      }}
    >
      <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type a species" list="evolve-species-options" autoFocus aria-label="Evolved into" />
      <datalist id="evolve-species-options">
        {speciesOptions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <button type="submit" className="button-small" disabled={!match}>
        Evolve
      </button>
    </form>
  );
}
