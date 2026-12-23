// The Team page: the party's six slots, the box and the graveyard (drag Pokémon between them or
// use the buttons), and under the party, its type matchups: what hits the team hard, and what
// its moves can and can't hit.

import { createContext, useContext, useEffect, useState, type CSSProperties, type DragEvent } from "react";
import { findSpecies, loadLearnset, type Dex } from "../data/dex";
import { TYPE_COLORS } from "../data/pokemonTypes";
import { effectiveness, typesIn } from "../data/typeChart";
import { boxedPokemon, deadPokemon, moveToBox, moveToParty, moveToSlot, partySlots, recordDeath } from "../party";
import { pokemonStatus, type Death, type Encounter } from "../types";
import { DeathForm } from "./DeathForm";
import { SpeciesLink, TypePill, usePokemonInfo } from "./PokemonInfo";
import { Sprite } from "./Sprite";

const DRAG_TYPE = "application/x-nuzdiary-pokemon";
const MOVE_SLOTS = 4;

/** The game or hack id, for learnsets */
const TeamContext = createContext({ datasetId: "" });

interface TeamViewProps {
  encounters: Encounter[];
  generation: number;
  datasetId: string;
  onChange: (encounters: Encounter[]) => void;
}

/** Where a dragged Pokémon is hovering: a party slot, or the box */
type DropTarget = number | "box" | null;

export function TeamView({ encounters, generation, datasetId, onChange }: TeamViewProps) {
  const { dex } = usePokemonInfo();
  const [hovered, setHovered] = useState<DropTarget>(null);
  const slots = partySlots(encounters);
  const party = slots.filter((p): p is Encounter => p !== null);
  const partyHasRoom = slots.includes(null);
  // The search bar: species or nickname. The party keeps its slots, fading what doesn't match;
  // the box and graveyard only show what matches.
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = (e: Encounter) =>
    !needle || e.species.toLowerCase().includes(needle) || !!e.nickname?.toLowerCase().includes(needle);
  const allBox = boxedPokemon(encounters);
  const allGraveyard = deadPokemon(encounters);
  const box = allBox.filter(matches);
  const graveyard = allGraveyard.filter(matches);

  // `onDragOver` must call preventDefault(), or the browser refuses the drop
  function dropZone(target: Exclude<DropTarget, null>, onDropPokemon: (id: string) => void) {
    return {
      onDragOver: (event: DragEvent) => {
        if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
        event.preventDefault();
        setHovered(target);
      },
      onDragLeave: () => setHovered((current) => (current === target ? null : current)),
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        setHovered(null);
        const id = event.dataTransfer.getData(DRAG_TYPE);
        if (id) onDropPokemon(id);
      },
    };
  }

  const setMoves = (id: string, moves: string[]) =>
    onChange(encounters.map((e) => (e.id === id ? { ...e, moves: moves.some(Boolean) ? moves : undefined } : e)));
  const die = (id: string) => (death: Death) => onChange(recordDeath(encounters, id, death));

  return (
    <TeamContext.Provider value={{ datasetId }}>
    <div className="team-view">
      <input
        type="search"
        className="team-search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search your Pokémon by species or nickname"
        aria-label="Search your Pokémon"
      />
      <section>
        <h3 className="section-title">Party · {party.length}/6</h3>
        <div className="party-slots">
          {slots.map((pokemon, index) => (
            <div
              key={index}
              className={`party-slot ${hovered === index ? "drop-hover" : ""} ${pokemon && !matches(pokemon) ? "party-slot-unmatched" : ""}`}
              {...dropZone(index, (id) => onChange(moveToSlot(encounters, id, index)))}
            >
              {pokemon ? (
                <PokemonCard
                  pokemon={pokemon}
                  place="party"
                  dex={dex}
                  onMoves={(moves) => setMoves(pokemon.id, moves)}
                  onToBox={() => onChange(moveToBox(encounters, pokemon.id))}
                  onDie={die(pokemon.id)}
                  onRemove={() => onChange(encounters.filter((e) => e.id !== pokemon.id))}
                />
              ) : (
                <span className="party-slot-empty">Empty slot</span>
              )}
            </div>
          ))}
        </div>
      </section>

      {party.length > 0 && dex && <TeamMatchups party={party} dex={dex} generation={generation} />}

      <section className={`box-area ${hovered === "box" ? "drop-hover" : ""}`} {...dropZone("box", (id) => onChange(moveToBox(encounters, id)))}>
        <h3 className="section-title">Box · {needle ? `${box.length}/${allBox.length}` : box.length}</h3>
        {box.length === 0 ? (
          <p className="empty-state empty-state-small">
            {needle && allBox.length ? `Nothing in the box matches “${query.trim()}”.` : "The box is empty. Drag party members here to bench them."}
          </p>
        ) : (
          <div className="pokemon-grid">
            {box.map((pokemon) => (
              <PokemonCard
                key={pokemon.id}
                pokemon={pokemon}
                place="box"
                dex={dex}
                partyHasRoom={partyHasRoom}
                onToParty={() => onChange(moveToParty(encounters, pokemon.id))}
                onDie={die(pokemon.id)}
                onRemove={() => onChange(encounters.filter((e) => e.id !== pokemon.id))}
              />
            ))}
          </div>
        )}
      </section>

      {graveyard.length > 0 && (
        <section>
          <h3 className="section-title">Graveyard · {needle ? `${graveyard.length}/${allGraveyard.length}` : graveyard.length}</h3>
          <div className="pokemon-grid">
            {graveyard.map((pokemon) => (
              <PokemonCard key={pokemon.id} pokemon={pokemon} place="graveyard" dex={dex} onToBox={() => onChange(moveToBox(encounters, pokemon.id))} onRemove={() => onChange(encounters.filter((e) => e.id !== pokemon.id))} />
            ))}
          </div>
        </section>
      )}
    </div>
    </TeamContext.Provider>
  );
}

// ---------- One Pokémon ----------

interface PokemonCardProps {
  pokemon: Encounter;
  place: "party" | "box" | "graveyard";
  dex: Dex | null;
  partyHasRoom?: boolean;
  onMoves?: (moves: string[]) => void;
  onToParty?: () => void;
  onToBox?: () => void;
  onDie?: (death: Death) => void;
  /** Take it out of the run altogether (logged by mistake), which frees its area */
  onRemove: () => void;
}

function PokemonCard({ pokemon, place, dex, partyHasRoom, onMoves, onToParty, onToBox, onDie, onRemove }: PokemonCardProps) {
  const [recordingDeath, setRecordingDeath] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const isDead = pokemonStatus(pokemon) === "dead";
  const types = (dex && findSpecies(dex, pokemon.species)?.types) ?? [];
  const level = pokemon.currentLevel ?? pokemon.level;

  return (
    <div
      className={`team-card team-card-${place}`}
      draggable={!isDead && !recordingDeath}
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_TYPE, pokemon.id);
        event.dataTransfer.effectAllowed = "move";
      }}
    >
      <div className="team-card-head">
        <Sprite species={pokemon.species} size={48} />
        <div className="team-card-name">
          <SpeciesLink species={pokemon.species}>
            <strong>{pokemon.nickname ?? pokemon.species}</strong>
          </SpeciesLink>
          <span className="team-card-meta">
            {pokemon.nickname && `${pokemon.species} · `}
            {level !== undefined && `Lv. ${level}`}
          </span>
          {pokemon.location && (
            <span className="team-card-met" title="Where it was caught (or hatched)">
              <span aria-hidden>📍</span> {pokemon.location}
            </span>
          )}
          <span className="team-card-types">
            {types.map((type) => (
              <TypePill key={type} type={type} />
            ))}
          </span>
        </div>
      </div>

      {place === "party" && onMoves && <MoveEditor moves={pokemon.moves ?? []} species={pokemon.species} dex={dex} onChange={onMoves} />}

      {isDead && pokemon.death && (
        <p className="team-card-meta">
          Died{pokemon.death.location && ` at ${pokemon.death.location}`}
          {pokemon.death.cause && ` · ${pokemon.death.cause}`}
        </p>
      )}

      {recordingDeath && onDie ? (
        <DeathForm
          defaultLevel={level}
          onConfirm={(death) => {
            onDie(death);
            setRecordingDeath(false);
          }}
          onCancel={() => setRecordingDeath(false)}
        />
      ) : (
        <div className="team-card-actions">
          {place === "box" && (
            <button className="button-small" onClick={onToParty} disabled={!partyHasRoom} title={partyHasRoom ? undefined : "Your party is full"}>
              To party
            </button>
          )}
          {place === "party" && (
            <button className="button-small" onClick={onToBox}>
              To box
            </button>
          )}
          {place !== "graveyard" && onDie && (
            <button className="button-small button-small-danger" onClick={() => setRecordingDeath(true)}>
              Died
            </button>
          )}
          {place === "graveyard" && (
            <button className="button-small" onClick={onToBox} title="Undo: move it back to the box">
              Undo
            </button>
          )}
          <button
            className="button-link team-card-remove"
            onClick={() => setConfirmingRemove(true)}
            title="Logged by mistake? Remove it from the run and free up its area"
          >
            Remove
          </button>
        </div>
      )}

      {confirmingRemove && (
        <p className="team-card-confirm" role="alert">
          Remove {pokemon.nickname ?? pokemon.species} from the run? {pokemon.location} will be free again.
          <span>
            <button className="button-small button-small-danger" onClick={onRemove}>
              Remove
            </button>
            <button className="button-small" onClick={() => setConfirmingRemove(false)}>
              Keep it
            </button>
          </span>
        </p>
      )}
    </div>
  );
}

/** Four move slots, filled in by syncs from the save or picked here; each takes its move's type colour */
function MoveEditor({ moves, species, dex, onChange }: { moves: string[]; species: string; dex: Dex | null; onChange: (moves: string[]) => void }) {
  const { datasetId } = useContext(TeamContext);
  const { randomized } = usePokemonInfo();
  const unknownLearnset = randomized.has("learnsets");
  const [learnable, setLearnable] = useState<string[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (unknownLearnset) {
      setLearnable(null);
      return;
    }
    loadLearnset(datasetId, species).then((learnset) => {
      if (cancelled || !learnset) return;
      const names = [...learnset.level.map(([, move]) => move), ...learnset.machine, ...learnset.tutor, ...learnset.egg];
      setLearnable([...new Set(names)].sort((a, b) => a.localeCompare(b)));
    });
    return () => {
      cancelled = true;
    };
  }, [datasetId, species, unknownLearnset]);
  const slots = Array.from({ length: MOVE_SLOTS }, (_, i) => moves[i] ?? "");
  return (
    <div className="team-moves">
      {slots.map((move, i) => (
        <MovePicker
          key={i}
          label={`Move ${i + 1}`}
          value={move}
          dex={dex}
          learnable={learnable}
          taken={slots.filter((m, j) => j !== i && m)}
          onPick={(picked) => onChange(slots.map((m, j) => (j === i ? picked : m)))}
        />
      ))}
    </div>
  );
}

/**
 * One move slot: click it for a list of the Pokémon's learnable moves, type to filter (any other
 * move shows too, below them), pick with a click or the arrow keys and Enter. Clear it to empty the slot.
 */
function MovePicker({ label, value, dex, learnable, taken, onPick }: {
  label: string;
  value: string;
  dex: Dex | null;
  learnable: string[] | null;
  taken: string[];
  onPick: (move: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const type = moveInfo(dex, value)?.type;

  const text = query.trim().toLowerCase();
  const matches = (name: string) => !taken.includes(name) && name.toLowerCase().includes(text);
  const own = (learnable ?? []).filter(matches);
  // Other moves only once something's typed: the full list would be hundreds long
  const others = text ? Object.keys(dex?.moves ?? {}).filter((name) => matches(name) && !own.includes(name)).slice(0, 20) : [];
  const options = [...own, ...others];

  function pick(move: string) {
    onPick(move);
    setOpen(false);
    setQuery("");
  }

  return (
    <div className="move-picker" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}>
      <input
        className="team-move"
        value={open ? query : value}
        placeholder={open ? value || "Search moves" : "—"}
        aria-label={label}
        role="combobox"
        aria-expanded={open}
        autoComplete="off"
        style={type ? ({ "--type-color": TYPE_COLORS[type] } as CSSProperties) : undefined}
        onFocus={() => {
          setOpen(true);
          setQuery("");
          setHighlight(0);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setHighlight(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") setHighlight((h) => Math.min(h + 1, options.length - 1));
          else if (event.key === "ArrowUp") setHighlight((h) => Math.max(h - 1, 0));
          else if (event.key === "Enter" && options[highlight]) pick(options[highlight]);
          else if (event.key === "Escape") (event.target as HTMLInputElement).blur();
          else return;
          event.preventDefault();
        }}
      />
      {open && (
        <ul className="move-picker-list" role="listbox">
          {value && (
            <li>
              <button type="button" className="move-picker-clear" onMouseDown={(e) => e.preventDefault()} onClick={() => pick("")}>
                Clear this slot
              </button>
            </li>
          )}
          {options.length === 0 && (
            <li className="move-picker-empty">{learnable === null && !text ? "Type a move's name" : "No moves match"}</li>
          )}
          {options.map((name, i) => {
            const info = moveInfo(dex, name);
            return (
              <li key={name}>
                {i === own.length && own.length > 0 && <span className="move-picker-divider">Other moves</span>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === highlight}
                  className={`move-picker-option ${i === highlight ? "highlighted" : ""}`}
                  style={info ? ({ "--type-color": TYPE_COLORS[info.type] } as CSSProperties) : undefined}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlight(i)}
                  onClick={() => pick(name)}
                >
                  <span>{name}</span>
                  {info && (
                    <small>
                      {info.type} · {info.category === "status" ? "status" : info.power ? `${info.power} power` : info.category}
                    </small>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** A move's dex entry, whatever the capitalisation */
function moveInfo(dex: Dex | null, name: string) {
  if (!dex || !name.trim()) return undefined;
  if (dex.moves[name]) return dex.moves[name];
  const key = name.trim().toLowerCase();
  const found = Object.keys(dex.moves).find((n) => n.toLowerCase() === key);
  return found ? dex.moves[found] : undefined;
}

// ---------- Type matchups ----------

const MULTIPLIER_LABELS: Record<number, string> = { 0: "0", 0.25: "¼", 0.5: "½", 2: "2", 4: "4" };

function TeamMatchups({ party, dex, generation }: { party: Encounter[]; dex: Dex; generation: number }) {
  // With randomized types only what the moves hit is known
  const typesKnown = !usePokemonInfo().randomized.has("types");
  const types = typesIn(generation);
  const typesOf = (e: Encounter) => findSpecies(dex, e.species)?.types ?? [];

  // Defence: each attacking type against each party member
  const defence = types.map((attack) => {
    const multipliers = party.map((e) => effectiveness(attack, typesOf(e), generation));
    return {
      attack,
      multipliers,
      weak: multipliers.filter((m) => m > 1).length,
      resist: multipliers.filter((m) => m < 1).length,
    };
  });

  // Attack: the party's damaging moves, and the best each defending type takes from any of them
  const damaging = party.flatMap((e) =>
    (e.moves ?? []).flatMap((name) => {
      const info = moveInfo(dex, name);
      return info && info.category !== "status" ? [{ who: e.nickname ?? e.species, move: name, type: info.type }] : [];
    }),
  );
  const withoutMoves = party.filter((e) => !(e.moves ?? []).some((m) => moveInfo(dex, m)));
  const coverage = types.map((defend) => {
    let best = -1;
    let by: string[] = [];
    for (const move of damaging) {
      const m = effectiveness(move.type, [defend], generation);
      if (m > best) [best, by] = [m, [`${move.who}'s ${move.move}`]];
      else if (m === best) by.push(`${move.who}'s ${move.move}`);
    }
    return { defend, best, by };
  });
  const group = (test: (m: number) => boolean) => coverage.filter((c) => test(c.best));

  return (
    <section className="team-matchups">
      {typesKnown && (
      <>
      <h3 className="section-title">What hits your team</h3>
      <p className="team-matchups-hint">
        How much each type of attack does to each party member, by their types (abilities like Levitate aren't counted).
        A type that's super effective on 3 or more of them, with nobody resisting, is marked.
      </p>
      <div className="matchup-table-wrap">
        <table className="matchup-table">
          <thead>
            <tr>
              <th scope="col">Attack</th>
              {party.map((e) => (
                <th key={e.id} scope="col" title={e.nickname ?? e.species}>
                  <Sprite species={e.species} size={54} />
                </th>
              ))}
              <th scope="col">Weak</th>
              <th scope="col">Resist</th>
            </tr>
          </thead>
          <tbody>
            {defence.map((row) => (
              <tr key={row.attack} className={row.weak >= 3 && row.resist === 0 ? "matchup-danger" : undefined}>
                <th scope="row">
                  <TypePill type={row.attack} />
                </th>
                {row.multipliers.map((m, i) => (
                  <td key={i} className={`matchup-cell matchup-${m > 1 ? "weak" : m === 0 ? "immune" : m < 1 ? "resist" : "neutral"}`}>
                    {MULTIPLIER_LABELS[m] ?? ""}
                  </td>
                ))}
                <td className="matchup-count">{row.weak || ""}</td>
                <td className="matchup-count">{row.resist || ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </>
      )}

      <h3 className="section-title">What your moves hit</h3>
      {damaging.length === 0 ? (
        <p className="empty-state empty-state-small">
          No attacking moves known yet. Sync from your save to fill them in, or type them into the party's move boxes above.
        </p>
      ) : (
        <>
          <p className="team-matchups-hint">
            The best any party member's attacking moves do to each type.
            {withoutMoves.length > 0 && ` No moves for ${withoutMoves.map((e) => e.nickname ?? e.species).join(", ")} yet.`}
          </p>
          <CoverageRow label="Super effective" tone="weak" items={group((m) => m > 1)} />
          <CoverageRow label="Only neutral" tone="neutral" items={group((m) => m === 1)} />
          <CoverageRow label="Resisted by all" tone="resist" items={group((m) => m > 0 && m < 1)} />
          <CoverageRow label="Can't hit" tone="immune" items={group((m) => m === 0)} />
        </>
      )}
    </section>
  );
}

function CoverageRow({ label, tone, items }: { label: string; tone: string; items: { defend: string; by: string[] }[] }) {
  if (items.length === 0) return null;
  return (
    <div className={`coverage-row coverage-${tone}`}>
      <span className="coverage-label">
        {label} · {items.length}
      </span>
      <span className="coverage-types">
        {items.map((item) => (
          <span key={item.defend} title={item.by.slice(0, 4).join(", ")}>
            <TypePill type={item.defend} />
          </span>
        ))}
      </span>
    </div>
  );
}
