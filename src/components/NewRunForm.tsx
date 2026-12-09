import { useState, type FormEvent } from "react";
import { charactersFor } from "../data/characters";
import { findGame, gamesByGeneration, GAMES } from "../data/games";
import { findHack, generationsLabel, ROM_HACKS, statsFor } from "../data/hacks";
import { OPTIONAL_RULES, PRESETS, type RulePreset } from "../data/rules";
import { runGameLabel } from "../labels";
import type { Run } from "../types";
import { GameBadge } from "./GameBadge";

interface NewRunFormProps {
  /** Called with the new run when the form is submitted. */
  onCreate: (run: Run) => void;
  onCancel: () => void;
}

const PRESET_IDS: RulePreset[] = ["regular", "hardcore"];

/** The New Run page: pick a game, name the run, and choose its rules. */
export function NewRunForm({ onCreate, onCancel }: NewRunFormProps) {
  const [gameId, setGameId] = useState(GAMES[0].id);
  // "" = the official game's encounter data, otherwise a ROM hack's id.
  const [hackId, setHackId] = useState("");
  const [playingAs, setPlayingAs] = useState("");
  const [name, setName] = useState("");
  const [startedOn, setStartedOn] = useState(todayIso());
  const [preset, setPreset] = useState<RulePreset>("regular");
  const [optional, setOptional] = useState<string[]>([]);
  const [custom, setCustom] = useState<string[]>([]);

  const game = findGame(gameId);
  const isHack = hackId !== "";
  const characters = charactersFor(gameId);
  const suggestedName = `${runGameLabel({ gameId, hackId: hackId || undefined })} Nuzlocke`;

  function pickGame(id: string) {
    setGameId(id);
    setHackId("");
  }

  /** A hack runs on its base game, so that's the run's game; the hack supplies the data. */
  function pickHack(id: string) {
    setHackId(id);
    setGameId(findHack(id)?.baseGameId ?? gameId);
  }

  const playingAsField = (
    <label className="field">
      <span>Playing as</span>
      <select value={playingAs || characters[0]?.id} onChange={(e) => setPlayingAs(e.target.value)}>
        {characters.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );

  function toggleOptional(id: string) {
    setOptional((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onCreate({
      id: crypto.randomUUID(),
      name: name.trim() || suggestedName,
      gameId,
      hackId: hackId || undefined,
      // Default to the first character (Brendan) when the game has a choice.
      playingAs: characters.length ? playingAs || characters[0].id : undefined,
      startedOn,
      status: "active",
      rules: "",
      ruleset: {
        preset,
        // Keep the order of the list, not the order they were ticked in.
        optional: OPTIONAL_RULES.map((r) => r.id).filter((id) => optional.includes(id)),
        custom: custom.map((r) => r.trim()).filter(Boolean),
      },
      encounters: [],
    });
  }

  return (
    <form className="new-run-form" onSubmit={handleSubmit}>
      <section className="form-card">
        <h3 className="section-title">Game</h3>
        {/* ROM hacks get their own list: they can play very differently from the game they're built on. */}
        <div className="segmented" role="tablist">
          <button type="button" role="tab" aria-selected={!isHack} className={!isHack ? "selected" : ""} onClick={() => pickGame(gameId)}>
            Official games
          </button>
          <button type="button" role="tab" aria-selected={isHack} className={isHack ? "selected" : ""} onClick={() => pickHack(hackId || ROM_HACKS[0].id)}>
            ROM hacks
          </button>
        </div>

        {isHack ? (
          <div className="hack-cards">
            {ROM_HACKS.map((hack) => {
              const base = findGame(hack.baseGameId);
              const stats = statsFor(hack.id);
              return (
                <label key={hack.id} className={`hack-card ${hackId === hack.id ? "selected" : ""}`}>
                  <input type="radio" name="hack" checked={hackId === hack.id} onChange={() => pickHack(hack.id)} />
                  {base && <GameBadge game={base} hack={hack} />}
                  <span className="hack-card-text">
                    <strong>{hack.name}</strong>
                    <small>
                      by {hack.author} · based on Pokémon {hack.basedOn ?? base?.name ?? hack.baseGameId}
                    </small>
                    <span className="hack-card-summary">{hack.summary}</span>
                    {hack.dataNote && <span className="hack-card-note">{hack.dataNote}</span>}
                    {stats && (
                      <span className="hack-card-facts">
                        {stats.species !== undefined && <span className="fact-chip">{stats.species} Pokémon</span>}
                        <span className="fact-chip">{generationsLabel(stats.generations)}</span>
                        <span className="fact-chip" title="Different Pokémon found in the wild or as gifts">
                          {stats.catchable} in the wild &amp; gifts
                        </span>
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        ) : (
          <div className="form-game-row">
            <div className="form-game-fields">
              <label className="field">
                <span>Game</span>
                <select value={gameId} onChange={(e) => pickGame(e.target.value)}>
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
              {characters.length > 0 && playingAsField}
            </div>
            {game && <GameBadge game={game} />}
          </div>
        )}
        {isHack && characters.length > 0 && playingAsField}

        <div className="encounter-form-row">
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={suggestedName} />
          </label>
          <label className="field field-date">
            <span>Started on</span>
            <input type="date" value={startedOn} onChange={(e) => setStartedOn(e.target.value)} required />
          </label>
        </div>
      </section>

      <section className="form-card">
        <h3 className="section-title">Rules</h3>
        <div className="preset-cards">
          {PRESET_IDS.map((id) => (
            <label key={id} className={`preset-card ${preset === id ? "selected" : ""}`}>
              <input type="radio" name="preset" checked={preset === id} onChange={() => setPreset(id)} />
              <strong>{PRESETS[id].name}</strong>
              <ul>
                {PRESETS[id].rules.map((rule) => (
                  <li key={rule.id} title={rule.description}>
                    {rule.name}
                  </li>
                ))}
              </ul>
            </label>
          ))}
        </div>

        <span className="field-label">Optional rules</span>
        <div className="optional-rules">
          {OPTIONAL_RULES.map((rule) => (
            <label key={rule.id} className={`optional-rule ${optional.includes(rule.id) ? "selected" : ""}`}>
              <input type="checkbox" checked={optional.includes(rule.id)} onChange={() => toggleOptional(rule.id)} />
              <span>
                <strong>{rule.name}</strong>
                <small>{rule.description}</small>
              </span>
            </label>
          ))}
        </div>

        <span className="field-label">Personal rules</span>
        {custom.map((rule, index) => (
          <div key={index} className="custom-rule">
            <input
              value={rule}
              onChange={(e) => setCustom((current) => current.map((r, i) => (i === index ? e.target.value : r)))}
              placeholder="e.g. Only one Pokémon of each type"
              autoFocus={index === custom.length - 1}
            />
            <button
              type="button"
              className="button-icon"
              onClick={() => setCustom((current) => current.filter((_, i) => i !== index))}
              aria-label="Remove this rule"
            >
              ✕
            </button>
          </div>
        ))}
        <button type="button" className="button-link" onClick={() => setCustom((current) => [...current, ""])}>
          + Add a personal rule
        </button>
      </section>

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
