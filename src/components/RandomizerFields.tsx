import { DEFAULT_RANDOMIZED, RANDOMIZED_PARTS, type RandomizedPart } from "../data/randomizer";

interface RandomizerFieldsProps {
  /** What's randomized; undefined when the game isn't */
  value: RandomizedPart[] | undefined;
  onChange: (value: RandomizedPart[] | undefined) => void;
}

/** The "Randomized game" switch and, once it's on, a tick for each thing the randomizer changed. */
export function RandomizerFields({ value, onChange }: RandomizerFieldsProps) {
  const parts = RANDOMIZED_PARTS.filter((p) => p.id !== "trainer-levels" || value?.includes("trainers"));
  const toggle = (id: RandomizedPart) => {
    const next = value?.includes(id) ? value.filter((p) => p !== id) : [...(value ?? []), id];
    // Keep the order of the list, not the order they were ticked in
    onChange(RANDOMIZED_PARTS.map((p) => p.id).filter((p) => next.includes(p) && (p !== "trainer-levels" || next.includes("trainers"))));
  };
  return (
    <div className="randomizer-fields">
      <label className="randomizer-switch">
        <input type="checkbox" checked={!!value} onChange={() => onChange(value ? undefined : DEFAULT_RANDOMIZED)} />
        <span>
          <strong>Randomized game</strong>
          <small>I'm playing a randomized copy, so hide the data that's no longer true.</small>
        </span>
      </label>
      {value && (
        <>
          <span className="field-label">What did you randomize?</span>
          <div className="optional-rules">
            {parts.map((part) => (
              <label key={part.id} className={`optional-rule ${value.includes(part.id) ? "selected" : ""}`}>
                <input type="checkbox" checked={value.includes(part.id)} onChange={() => toggle(part.id)} />
                <span>
                  <strong>{part.name}</strong>
                  <small>{part.description}</small>
                </span>
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
