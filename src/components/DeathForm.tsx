import { useState, type FormEvent } from "react";
import type { Death } from "../types";

interface DeathFormProps {
  /** Pre-fills the level field, e.g. with the level it was caught at. */
  defaultLevel?: number;
  onConfirm: (death: Death) => void;
  onCancel: () => void;
}

/** Small inline form for recording where, how and at what level a Pokémon died. */
export function DeathForm({ defaultLevel, onConfirm, onCancel }: DeathFormProps) {
  const [location, setLocation] = useState("");
  const [cause, setCause] = useState("");
  const [level, setLevel] = useState(defaultLevel?.toString() ?? "");

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsedLevel = Number.parseInt(level, 10);
    onConfirm({
      location: location.trim(),
      cause: cause.trim(),
      level: Number.isNaN(parsedLevel) ? undefined : parsedLevel,
    });
  }

  return (
    <form className="death-form" onSubmit={handleSubmit}>
      <label className="field">
        <span>Where</span>
        {/* autoFocus puts the cursor here as soon as the form opens */}
        <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Rustboro Gym" autoFocus />
      </label>
      <label className="field">
        <span>What happened</span>
        <input value={cause} onChange={(e) => setCause(e.target.value)} placeholder="Crit from Nosepass" />
      </label>
      <label className="field field-narrow">
        <span>Level</span>
        <input type="number" min={1} max={100} value={level} onChange={(e) => setLevel(e.target.value)} />
      </label>
      <div className="form-actions">
        <button type="button" className="button-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="button-danger">
          Record death
        </button>
      </div>
    </form>
  );
}
