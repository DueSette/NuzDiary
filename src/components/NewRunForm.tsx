import { useState, type FormEvent } from "react";
import { findGame, gamesByGeneration, GAMES } from "../data/games";
import { runGameLabel } from "../labels";
import type { Run } from "../types";
import { GameBadge } from "./GameBadge";

interface NewRunFormProps {
  /** Called with the new run when the form is submitted. */
  onCreate: (run: Run) => void;
  onCancel: () => void;
}

const VARIANT_SUGGESTIONS = ["Kaizo", "Hardcore", "Randomizer", "Wedlocke", "Soul Link"];

/** Form for starting a new run: pick a game, name it, set a start date and note the rules. */
export function NewRunForm({ onCreate, onCancel }: NewRunFormProps) {
  // Each form field is a piece of state; typing updates it and React re-renders.
  const [gameId, setGameId] = useState(GAMES[0].id);
  const [name, setName] = useState("");
  const [startedOn, setStartedOn] = useState(todayIso());
  const [variant, setVariant] = useState("");
  const [rules, setRules] = useState("");

  const game = findGame(gameId);
  const trimmedVariant = variant.trim();
  // If the name is left empty, suggest one based on the chosen game and variant.
  const suggestedName = `${runGameLabel({ gameId, variant: trimmedVariant })} Nuzlocke`;

  function handleSubmit(event: FormEvent) {
    event.preventDefault(); // stop the browser from reloading the page on submit
    onCreate({
      id: crypto.randomUUID(),
      name: name.trim() || suggestedName,
      gameId,
      variant: trimmedVariant || undefined,
      startedOn,
      status: "active",
      rules: rules.trim(),
      encounters: [],
    });
  }

  return (
    <form className="new-run-form" onSubmit={handleSubmit}>
      <h2>New run</h2>

      <div className="form-game-row">
        <label className="field">
          <span>Game</span>
          <select value={gameId} onChange={(e) => setGameId(e.target.value)}>
            {gamesByGeneration().map(({ generation, games }) => (
              <optgroup key={generation} label={`Generation ${generation}`}>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {game && <GameBadge game={game} />}
      </div>

      <label className="field">
        <span>Variant (optional)</span>
        <input
          value={variant}
          onChange={(e) => setVariant(e.target.value)}
          placeholder="e.g. Kaizo, Randomizer"
          list="variant-suggestions"
        />
        {/* A <datalist> gives the input suggestions while still allowing any text. */}
        <datalist id="variant-suggestions">
          {VARIANT_SUGGESTIONS.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      </label>

      <label className="field">
        <span>Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={suggestedName} />
      </label>

      <label className="field">
        <span>Started on</span>
        <input type="date" value={startedOn} onChange={(e) => setStartedOn(e.target.value)} required />
      </label>

      <label className="field">
        <span>Rules (optional)</span>
        <textarea
          value={rules}
          onChange={(e) => setRules(e.target.value)}
          placeholder="e.g. Dupes clause, no items in battle, level caps"
          rows={3}
        />
      </label>

      <div className="form-actions">
        <button type="button" className="button-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="button-primary">
          Start run
        </button>
      </div>
    </form>
  );
}

/** Today's date as "YYYY-MM-DD" in local time (the format <input type="date"> uses). */
function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}
