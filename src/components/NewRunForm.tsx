import { useEffect, useState, type FormEvent } from "react";
import { charactersFor } from "../data/characters";
import { findGame, gamesByGeneration, GAMES, savesReadable } from "../data/games";
import { findHack, generationsLabel, hackVersions, LISTED_HACKS, statsFor, type RomHack } from "../data/hacks";
import { OPTIONAL_RULES, PRESETS, type RulePreset } from "../data/rules";
import type { RandomizedPart } from "../data/randomizer";
import { runGameLabel } from "../labels";
import { reparse, setPendingSync, type PickedSave } from "../saveFiles";
import { gameMismatch, linkSave } from "../sync";
import type { Run } from "../types";
import { GameBadge } from "./GameBadge";
import { RandomizerFields } from "./RandomizerFields";
import { SavePicker } from "./SavePicker";

interface NewRunFormProps {
  /** Called with the new run when the form is submitted. */
  onCreate: (run: Run) => void;
  onCancel: () => void;
}

const PRESET_IDS: RulePreset[] = ["regular", "hardcore"];

/** The New Run page: pick a game, name the run, and choose its rules. */
export function NewRunForm({ onCreate, onCancel }: NewRunFormProps) {
  const [gameId, setGameId] = useState(GAMES[0].id);
  // Which tab of the Game section is showing
  const [source, setSource] = useState<"official" | "hack">("official");
  // The ROM hack picked on the ROM hacks tab, "" until one is
  const [hackId, setHackId] = useState("");
  // The hack's difficulty mode; hacks that have them need one before the run can start
  const [difficulty, setDifficulty] = useState("");
  // The ROM hack list folds away once one is picked, so the rest of the form is in reach
  const [hackListOpen, setHackListOpen] = useState(true);
  // Likewise the official games: open until one is picked
  const [gamePicked, setGamePicked] = useState(false);
  const [playingAs, setPlayingAs] = useState("");
  const [name, setName] = useState("");
  const [startedOn, setStartedOn] = useState(todayIso());
  const [preset, setPreset] = useState<RulePreset>("regular");
  const [optional, setOptional] = useState<string[]>([]);
  const [custom, setCustom] = useState<string[]>([]);
  // What a randomizer changed; undefined when the game isn't randomized
  const [randomized, setRandomized] = useState<RandomizedPart[] | undefined>();
  // The in-game save to link, already read so the player knows it works
  const [picked, setPicked] = useState<PickedSave | null>(null);

  const game = findGame(gameId);
  const isHack = source === "hack";
  const hack = isHack ? findHack(hackId) : undefined;
  // A hack that comes as a pair (Sacred Gold / Storm Silver) is listed once; the version is picked after
  const versions = hack ? hackVersions(hack.id) : [];
  const characters = charactersFor(gameId);
  // A save picked before the game: read it again, since the game can decide how (see parseSave)
  useEffect(() => {
    setPicked((current) => {
      if (!current) return current;
      try {
        return reparse(current, { game: gameId, hack: hack?.id });
      } catch {
        return current;
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, hack?.id]);
  const saveWarning = picked && gameMismatch(picked.save, gameId, game?.generation, hack);
  // A save that gives away its game (an Inclement Emerald save picked for Emerald): offer to switch to it
  const detected = picked?.save.detectedHack;
  const detectedHack = detected ? findHack(detected) : undefined;
  const saveFix = !saveWarning
    ? undefined
    : detectedHack && detectedHack.id !== hack?.id
      ? { label: `Switch to ${detectedHack.name}`, onClick: () => { setSource("hack"); pickHack(detectedHack.id); } }
      : detected === null && hack
        ? { label: `Switch to Pokémon ${findGame(hack.baseGameId)?.name ?? hack.baseGameId}`, onClick: () => { showOfficial(); pickGame(hack.baseGameId); } }
        : undefined;
  const suggestedName = `${runGameLabel({ gameId, hackId: hack?.id })} Nuzlocke`;

  // Why the run can't start yet, shown next to the disabled Start button
  const missing = !isHack && !gamePicked
    ? "Pick a game first."
    : isHack && !hack
    ? "Pick a ROM hack first."
    : hack?.difficulties && !hack.difficulties.some((d) => d.id === difficulty)
      ? `Pick the difficulty you're playing ${hack.name} on.`
      : null;

  function showOfficial() {
    setSource("official");
    if (hack) {
      setGameId(GAMES[0].id);
      setGamePicked(false);
    }
    setHackId("");
    setDifficulty("");
  }

  function showHacks() {
    setSource("hack");
    setHackListOpen(!hack);
  }

  function pickGame(id: string) {
    setGameId(id);
    setGamePicked(true);
  }

  /** A hack runs on its base game, so that's the run's game; the hack supplies the data. */
  function pickHack(id: string) {
    // Switching version (Blaze Black 2 to Volt White 2 Redux) keeps the difficulty, which both have
    if (hackVersions(id)[0]?.id !== versions[0]?.id) setDifficulty("");
    setHackId(id);
    setGameId(findHack(id)?.baseGameId ?? gameId);
    setHackListOpen(false);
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
    if (missing) return;
    const id = crypto.randomUUID();
    // The run's page opens the review for this save's Pokémon once the run exists
    if (picked && savesReadable(hack?.baseGameId ?? gameId, hack?.id)) setPendingSync(id, picked);
    onCreate({
      id,
      name: name.trim() || suggestedName,
      gameId,
      hackId: hack?.id,
      difficulty: hack?.difficulties ? difficulty : undefined,
      // Default to the first character (Brendan) when the game has a choice.
      playingAs: characters.length ? playingAs || characters[0].id : undefined,
      randomized,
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
      save: picked ? linkSave(picked) : undefined,
    });
  }

  return (
    <form className="new-run-form" onSubmit={handleSubmit}>
      <section className="form-card">
        <h3 className="section-title">Game</h3>
        {/* ROM hacks get their own list: they can play very differently from the game they're built on. */}
        <div className="segmented" role="tablist">
          <button type="button" role="tab" aria-selected={!isHack} className={!isHack ? "selected" : ""} onClick={showOfficial}>
            Official games
          </button>
          <button type="button" role="tab" aria-selected={isHack} className={isHack ? "selected" : ""} onClick={showHacks}>
            ROM hacks
          </button>
        </div>

        {isHack ? (
          hackListOpen || !hack ? (
            <div className="hack-tiles">
              {LISTED_HACKS.map((h) => (
                <HackTile key={h.id} hack={h} selected={versions[0]?.id === h.id} onPick={() => pickHack(h.id)} />
              ))}
            </div>
          ) : (
            <div className="hack-picked">
              <HackCard hack={hack} title={versions[0]?.pairName} selected />
              <button type="button" className="button-secondary hack-change" onClick={() => setHackListOpen(true)}>
                Change ROM hack
              </button>
            </div>
          )
        ) : (
          gamePicked && game ? (
            <div className="hack-picked">
              <div className="hack-card selected">
                <GameBadge game={game} />
                <span className="hack-card-text">
                  <strong>Pokémon {game.name}</strong>
                  <small>
                    Generation {game.generation} · {game.region} · {game.platform}
                  </small>
                </span>
              </div>
              <button type="button" className="button-secondary hack-change" onClick={() => setGamePicked(false)}>
                Change game
              </button>
              {characters.length > 0 && playingAsField}
            </div>
          ) : (
            <div className="game-generations">
              {gamesByGeneration().map(({ generation, games }) => (
                <section key={generation} className="game-generation">
                  <h4>
                    Generation {generation} <span>· {[...new Set(games.map((g) => g.region))].join(", ")}</span>
                  </h4>
                  <div className="game-tiles">
                    {games.map((g) => (
                      <label key={g.id} className={`game-tile ${g.id === gameId && gamePicked ? "selected" : ""}`} title={`Pokémon ${g.name} · ${g.region} · ${g.platform}`}>
                        <input type="radio" name="game" checked={g.id === gameId && gamePicked} onChange={() => pickGame(g.id)} />
                        <GameBadge game={g} />
                        <span>{g.name}</span>
                      </label>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )
        )}

        {versions.length > 1 && !hackListOpen && (
          <fieldset className="difficulty-field">
            <legend>Version</legend>
            <div className="difficulty-cards">
              {versions.map((v) => (
                <label key={v.id} className={`difficulty-card ${v.id === hack?.id ? "selected" : ""}`}>
                  <input type="radio" name="hack-version" checked={v.id === hack?.id} onChange={() => pickHack(v.id)} />
                  <strong>{v.name}</strong>
                  <small>Based on Pokémon {findGame(v.baseGameId)?.name ?? v.baseGameId}</small>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {hack?.difficulties && !hackListOpen && (
          <fieldset className="difficulty-field">
            <legend>
              Difficulty <span className="required-mark">required</span>
            </legend>
            <p className="difficulty-hint">Levels, teams, items and EV/IV spreads depend on it.</p>
            <div className="difficulty-cards">
              {hack.difficulties.map((d) => (
                <label key={d.id} className={`difficulty-card ${difficulty === d.id ? "selected" : ""}`}>
                  <input type="radio" name="difficulty" checked={difficulty === d.id} onChange={() => setDifficulty(d.id)} required />
                  <strong>{d.name}</strong>
                  <small>{d.description}</small>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {hack && !hackListOpen && characters.length > 0 && playingAsField}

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

      {savesReadable(hack?.baseGameId ?? gameId, hack?.id) && (
        <section className="form-card">
          <h3 className="section-title">
            Save file <span className="optional-mark">optional</span>
          </h3>
          <p className="form-card-hint">
            Link your in-game save to fill in catches, evolutions and deaths from it. You can also add it later from the
            run's page.
          </p>
          <SavePicker hint={{ game: gameId, hack: hack?.id }} picked={picked} onPick={setPicked} warning={saveWarning} fix={saveFix} />
        </section>
      )}

      <section className="form-card">
        <h3 className="section-title">
          Randomizer <span className="optional-mark">optional</span>
        </h3>
        <RandomizerFields value={randomized} onChange={setRandomized} />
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
        {missing && <span className="form-actions-hint">{missing}</span>}
        <button type="submit" className="button-primary" disabled={missing !== null}>
          Start run
        </button>
      </div>
    </form>
  );
}

/** "by Drayano · based on Pokémon HeartGold" */
function hackByline(hack: RomHack, pair?: boolean): string {
  const based = pair
    ? hackVersions(hack.id).map((v) => findGame(v.baseGameId)?.name ?? v.baseGameId).join(" / ")
    : hack.basedOn ?? findGame(hack.baseGameId)?.name ?? hack.baseGameId;
  return `by ${hack.author} · based on Pokémon ${based}`;
}

/**
 * A ROM hack in the New Run list: a small tile (cover, name, author) in a grid, so the list
 * fits on a screen. What sets it apart and what its data covers show when it's hovered or
 * focused, and in full once it's picked.
 */
function HackTile({ hack, selected, onPick }: { hack: RomHack; selected: boolean; onPick: () => void }) {
  const base = findGame(hack.baseGameId);
  return (
    <label className={`hack-tile ${selected ? "selected" : ""}`}>
      <input type="radio" name="hack" checked={selected} onChange={onPick} />
      {base && <GameBadge game={base} hack={hack} />}
      <span className="hack-tile-text">
        <strong>{hack.pairName ?? hack.name}</strong>
        <small>by {hack.author}</small>
      </span>
      <span className="hack-tile-details" role="tooltip">
        <small>{hackByline(hack, !!hack.pairName)}</small>
        <HackDetails hack={hack} />
      </span>
    </label>
  );
}

/** The picked ROM hack, folded out: its cover, who made it, and what its data covers. */
function HackCard({ hack, title, selected }: { hack: RomHack; title?: string; selected: boolean }) {
  const base = findGame(hack.baseGameId);
  return (
    <div className={`hack-card ${selected ? "selected" : ""}`}>
      {base && <GameBadge game={base} hack={hack} />}
      <span className="hack-card-text">
        <strong>{title ?? hack.name}</strong>
        <small>{hackByline(hack, !!title)}</small>
        <HackDetails hack={hack} />
      </span>
    </div>
  );
}

/** What sets a hack apart, what its data leaves out, and a few facts about its Pokémon. */
function HackDetails({ hack }: { hack: RomHack }) {
  const stats = statsFor(hack.id);
  return (
    <>
      <span className="hack-card-summary">{hack.summary}</span>
      {hack.dataNote && <span className="hack-card-note">{hack.dataNote}</span>}
      {stats && (
        <span className="hack-card-facts">
          {stats.species !== undefined && <span className="fact-chip">{stats.species} Pokémon</span>}
          <span className="fact-chip">{generationsLabel(stats.generations)}</span>
          <span className="fact-chip" title="Different Pokémon found in the wild or as gifts">
            {stats.catchable} in the wild &amp; gifts
          </span>
          {hack.difficulties && <span className="fact-chip">{hack.difficulties.length} difficulty modes</span>}
        </span>
      )}
    </>
  );
}

/** Today's date as "YYYY-MM-DD" in local time (the format <input type="date"> uses). */
function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}
