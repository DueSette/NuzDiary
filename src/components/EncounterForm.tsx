import { useState, type FormEvent } from "react";
import { OUTCOME_LABELS } from "../labels";
import type { Encounter, EncounterOutcome } from "../types";

interface EncounterFormProps {
  /** Locations already used in this run, to warn about breaking the one-per-location rule. */
  usedLocations: string[];
  onAdd: (encounter: Encounter) => void;
  onCancel: () => void;
}

const OUTCOMES: EncounterOutcome[] = ["caught", "failed", "skipped"];

/** Form for recording the first encounter on a location. */
export function EncounterForm({ usedLocations, onAdd, onCancel }: EncounterFormProps) {
  const [location, setLocation] = useState("");
  const [species, setSpecies] = useState("");
  const [level, setLevel] = useState("");
  const [outcome, setOutcome] = useState<EncounterOutcome>("caught");
  const [nickname, setNickname] = useState("");

  // Derived values: computed from state on every render, never stored separately.
  const trimmedLocation = location.trim();
  const isDuplicateLocation = usedLocations.some(
    (used) => used.toLowerCase() === trimmedLocation.toLowerCase(),
  );
  const canSubmit = trimmedLocation !== "" && species.trim() !== "";

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;

    const parsedLevel = Number.parseInt(level, 10);
    onAdd({
      id: crypto.randomUUID(),
      location: trimmedLocation,
      species: species.trim(),
      level: Number.isNaN(parsedLevel) ? undefined : parsedLevel,
      outcome,
      nickname: outcome === "caught" && nickname.trim() ? nickname.trim() : undefined,
    });

    // Clear the form for the next encounter, keeping the chosen outcome.
    setLocation("");
    setSpecies("");
    setLevel("");
    setNickname("");
  }

  return (
    <form className="encounter-form" onSubmit={handleSubmit}>
      <div className="encounter-form-row">
        <label className="field">
          <span>Location</span>
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Route 101" autoFocus />
        </label>
        <label className="field">
          <span>Species</span>
          <input value={species} onChange={(e) => setSpecies(e.target.value)} placeholder="Zigzagoon" />
        </label>
        <label className="field field-narrow">
          <span>Level</span>
          <input
            type="number"
            min={1}
            max={100}
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            placeholder="3"
          />
        </label>
      </div>

      <div className="encounter-form-row">
        <fieldset className="field outcome-picker">
          <span>Outcome</span>
          <div className="segmented">
            {OUTCOMES.map((value) => (
              <label key={value} className={outcome === value ? "selected" : ""}>
                <input
                  type="radio"
                  name="outcome"
                  value={value}
                  checked={outcome === value}
                  onChange={() => setOutcome(value)}
                />
                {OUTCOME_LABELS[value]}
              </label>
            ))}
          </div>
        </fieldset>

        {/* The nickname field only appears for caught Pokémon. */}
        {outcome === "caught" && (
          <label className="field">
            <span>Nickname (optional)</span>
            <input value={nickname} onChange={(e) => setNickname(e.target.value)} />
          </label>
        )}
      </div>

      <div className="encounter-form-footer">
        {isDuplicateLocation ? (
          <p className="warning">You already have an encounter on {trimmedLocation}.</p>
        ) : (
          <span />
        )}
        <div className="form-actions">
          <button type="button" className="button-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="button-primary" disabled={!canSubmit}>
            Add encounter
          </button>
        </div>
      </div>
    </form>
  );
}
