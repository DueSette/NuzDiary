import { useState, type CSSProperties, type FormEvent } from "react";
import { type Area, type AreaEncounter, type EncounterData } from "../data/encounterData";
import { OUTCOME_LABELS } from "../labels";
import type { Encounter, EncounterOutcome } from "../types";
import { methodLook, MethodIcon } from "./MethodIcon";
import { SpeciesSummary } from "./PokemonInfo";
import { Sprite } from "./Sprite";

interface EncounterFormProps {
  /** The game's areas and encounters; null when there's no data (then everything is typed by hand). */
  data: EncounterData | null;
  /** Every species name valid for this game, for the species suggestions. */
  speciesOptions: string[];
  /** Encounters already recorded in this run. */
  existing: Encounter[];
  /** Species (lower case) in the line of one already caught in this run, flagged as possible dupes. */
  owned: Set<string>;
  onAdd: (encounter: Encounter) => void;
  onCancel: () => void;
  /** Start with this area picked (e.g. "Log encounter" on the roadmap) */
  initialAreaId?: string;
}

const OUTCOMES: EncounterOutcome[] = ["caught", "failed"];
/** Select value for "type a location that isn't in the list". */
const CUSTOM = "__custom";

/** Form for recording the first encounter in an area. */
/** The tab for an area's main map, when its random encounters don't name a part */
const MAIN_AREA = "Main area";

export function EncounterForm({ data, speciesOptions, existing, owned, onAdd, onCancel, initialAreaId }: EncounterFormProps) {
  const usedAreaIds = new Set(existing.map((e) => e.areaId).filter(Boolean));
  const usedNames = new Set(existing.map((e) => e.location.toLowerCase()));
  const isUsed = (area: Area) => usedAreaIds.has(area.id) || usedNames.has(area.name.toLowerCase());

  // Start on the first area of the roadmap that has no encounter yet.
  const [areaChoice, setAreaChoice] = useState(
    () => data?.areas.find((a) => a.id === initialAreaId)?.id ?? data?.areas.find((a) => !isUsed(a))?.id ?? CUSTOM,
  );
  const [customLocation, setCustomLocation] = useState("");
  const [species, setSpecies] = useState("");
  const [level, setLevel] = useState("");
  const [outcome, setOutcome] = useState<EncounterOutcome>("caught");
  const [nickname, setNickname] = useState("");
  // Which floor/part of the area the suggestions show, for areas that have several.
  const [subAreaChoice, setSubAreaChoice] = useState<string | null>(null);

  const area = data?.areas.find((a) => a.id === areaChoice);
  const location = area ? area.name : customLocation.trim();
  const isDuplicateLocation = area ? isUsed(area) : usedNames.has(location.toLowerCase());
  const trimmedSpecies = species.trim();
  // In a randomized run the list leaves out what was changed, so anything could be there
  const isRandomized = !!area?.unknownMethods?.length;
  const isTypedDupe = isRandomized && owned.has(trimmedSpecies.toLowerCase());
  const notInArea =
    area !== undefined &&
    !isRandomized &&
    trimmedSpecies !== "" &&
    !area.encounters.some((e) => e.species.toLowerCase() === trimmedSpecies.toLowerCase());
  const canSubmit = location !== "" && trimmedSpecies !== "";

  function pickSuggestion(encounter: AreaEncounter) {
    setSpecies(encounter.species);
    // Only fill the level when it's a fixed one; for a range, the player knows the actual level.
    setLevel(encounter.minLevel !== undefined && encounter.minLevel === encounter.maxLevel ? String(encounter.minLevel) : "");
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    const parsedLevel = Number.parseInt(level, 10);
    onAdd({
      id: crypto.randomUUID(),
      location,
      areaId: area?.id,
      species: trimmedSpecies,
      level: Number.isNaN(parsedLevel) ? undefined : parsedLevel,
      outcome,
      nickname: outcome === "caught" && nickname.trim() ? nickname.trim() : undefined,
    });
  }

  // An area's parts (floors, sections), in the data's order. Picking one only filters the
  // suggestions; it isn't stored, because the whole area counts as one encounter.
  // Random encounters with no part, in an area that has parts, are the main map's own table:
  // they get a tab of their own rather than mixing into every part's rates.
  const partOf = (e: AreaEncounter) => e.subArea ?? (e.rate !== undefined && hasParts ? MAIN_AREA : undefined);
  const hasParts = (area?.encounters ?? []).some((e) => e.subArea !== undefined);
  const subAreas = [...new Set((area?.encounters ?? []).map(partOf).filter((x) => x !== undefined))];
  const subArea = subAreaChoice !== null && subAreas.includes(subAreaChoice) ? subAreaChoice : subAreas[0];
  // Other encounters without a part (e.g. a gift) apply to the whole area, so they show on every tab.
  const shown = (area?.encounters ?? []).filter((e) => partOf(e) === undefined || partOf(e) === subArea);

  // Group by method, keeping the data's order (grass first, gifts last).
  const byMethod = new Map<string, AreaEncounter[]>();
  for (const encounter of shown) {
    byMethod.set(encounter.method, [...(byMethod.get(encounter.method) ?? []), encounter]);
  }

  return (
    <form className="encounter-form" onSubmit={handleSubmit}>
      <div className="encounter-form-row">
        {data && (
          <label className="field">
            <span>Area</span>
            <select value={areaChoice} onChange={(e) => setAreaChoice(e.target.value)}>
              {data.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {isUsed(a) ? `✓ ${a.name}` : a.name}
                </option>
              ))}
              <option value={CUSTOM}>Somewhere else…</option>
            </select>
          </label>
        )}
        {areaChoice === CUSTOM && (
          <label className="field">
            <span>Location</span>
            <input
              value={customLocation}
              onChange={(e) => setCustomLocation(e.target.value)}
              placeholder="Route 101"
              autoFocus
            />
          </label>
        )}
      </div>

      {area && subAreas.length > 1 && (
        <div className="sub-area-tabs" role="tablist" aria-label={`Parts of ${area.name}`}>
          {subAreas.map((name) => (
            <button
              type="button"
              role="tab"
              key={name}
              aria-selected={name === subArea}
              className={`sub-area-tab ${name === subArea ? "selected" : ""}`}
              onClick={() => setSubAreaChoice(name)}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      {isRandomized && <p className="form-card-hint">The Pokémon here are randomized: type what you found.</p>}
      {area && shown.length > 0 && (
        <div className="area-encounters">
          {[...byMethod.entries()].map(([method, encounters]) => (
            // Each method gets its own colour (see MethodIcon.tsx), read by the CSS as --method-color.
            <div
              key={method}
              className="area-method"
              style={{ "--method-color": methodLook(method, area.name).color } as CSSProperties}
            >
              <span className="area-method-label">
                <MethodIcon method={method} areaName={area.name} />
                {methodLook(method, area.name).label}
              </span>
              <div className="area-method-chips">
                {encounters.map((e) => {
                  const isOwned = owned.has(e.species.toLowerCase());
                  const isPicked = e.species.toLowerCase() === trimmedSpecies.toLowerCase();
                  return (
                    <button
                      type="button"
                      key={`${e.species}-${e.note ?? ""}`}
                      className={`species-chip ${isPicked ? "picked" : ""} ${isOwned ? "owned" : ""}`}
                      onClick={() => pickSuggestion(e)}
                      title={isOwned ? "You already caught one of its evolution line: possible dupe" : undefined}
                    >
                      <Sprite species={e.species} size={61} />
                      <span className="species-chip-text">
                        <strong>{e.species}</strong>
                        <span>{chipDetails(e)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="encounter-form-row">
        <label className="field">
          <span>Species</span>
          <input
            value={species}
            onChange={(e) => setSpecies(e.target.value)}
            placeholder={isRandomized && !shown.length ? "Type a species" : "Pick above or type"}
            list="species-options"
          />
          <datalist id="species-options">
            {speciesOptions.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </label>
        <label className="field field-narrow">
          <span>Level</span>
          <input type="number" min={1} max={100} value={level} onChange={(e) => setLevel(e.target.value)} />
        </label>
      </div>

      {trimmedSpecies && <SpeciesSummary species={trimmedSpecies} />}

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

        {outcome === "caught" && (
          <label className="field">
            <span>Nickname (optional)</span>
            <input value={nickname} onChange={(e) => setNickname(e.target.value)} />
          </label>
        )}
      </div>

      <div className="encounter-form-footer">
        <div>
          {isDuplicateLocation && <p className="warning">You already have an encounter in {location}.</p>}
          {isTypedDupe && <p className="warning">You already caught {trimmedSpecies} or its evolution line: possible dupe.</p>}
          {notInArea && <p className="warning">{trimmedSpecies} isn't listed for {location}.</p>}
        </div>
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

/** "Lv. 3–5 · 20% · Night", leaving out whatever the data doesn't know. */
function chipDetails(e: AreaEncounter): string {
  const parts: string[] = [];
  if (e.minLevel !== undefined) {
    parts.push(e.minLevel === e.maxLevel ? `Lv. ${e.minLevel}` : `Lv. ${e.minLevel}–${e.maxLevel}`);
  }
  if (e.rate !== undefined) parts.push(`${e.rate}%`);
  if (e.note) parts.push(e.note);
  return parts.join(" · ");
}
