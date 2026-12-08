import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  catchChances,
  findSpecies,
  formatRange,
  genderText,
  ivRanges,
  loadDex,
  loadLearnset,
  natureEffect,
  STAT_NAMES,
  statRanges,
  type Dex,
  type DexSpecies,
  type Learnset,
  type MoveInfo,
  type TrainerStats,
} from "../data/dex";
import type { TeamMember } from "../data/milestones";
import { TYPE_COLORS } from "../data/pokemonTypes";
import { Sprite } from "./Sprite";
import { ItemLabel } from "./ItemIcon";

// ---------- Context ----------
// Any component inside <PokemonInfoProvider> can read the run's Pokédex and open the info
// panel, without every component in between passing them down as props.

/** What the panel shows: a species, and optionally a trainer's Pokémon of that species. */
interface InfoTarget {
  species: string;
  member?: TeamMember;
}

interface PokemonInfoValue {
  dex: Dex | null;
  trainerStats: TrainerStats | null;
  show: (target: InfoTarget) => void;
}

const PokemonInfoContext = createContext<PokemonInfoValue>({ dex: null, trainerStats: null, show: () => {} });

export function usePokemonInfo() {
  return useContext(PokemonInfoContext);
}

interface ProviderProps {
  /** The game or ROM hack id whose Pokédex to use */
  datasetId: string;
  trainerStats: TrainerStats | null;
  children: ReactNode;
}

/** Loads the run's Pokédex and shows the info panel on top of `children` when asked. */
export function PokemonInfoProvider({ datasetId, trainerStats, children }: ProviderProps) {
  const [dex, setDex] = useState<Dex | null>(null);
  const [target, setTarget] = useState<InfoTarget | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadDex(datasetId)
      .then((data) => !cancelled && setDex(data))
      .catch(() => !cancelled && setDex(null));
    return () => {
      cancelled = true;
    };
  }, [datasetId]);

  return (
    <PokemonInfoContext.Provider value={{ dex, trainerStats, show: setTarget }}>
      {children}
      {target && dex && (
        <PokemonInfoPanel
          dex={dex}
          datasetId={datasetId}
          target={target}
          trainerStats={trainerStats}
          onClose={() => setTarget(null)}
        />
      )}
    </PokemonInfoContext.Provider>
  );
}

/** A species name that opens the info panel when clicked. */
export function SpeciesLink({ species, member, children }: { species: string; member?: TeamMember; children?: ReactNode }) {
  const { dex, show } = usePokemonInfo();
  if (!dex || !findSpecies(dex, species)) return <>{children ?? species}</>;
  return (
    <button type="button" className="species-link" onClick={() => show({ species, member })} title="Show Pokédex info">
      {children ?? species}
    </button>
  );
}

// ---------- Small pieces ----------

export function TypePill({ type }: { type: string }) {
  return (
    <span className="type-pill" style={{ "--type-color": TYPE_COLORS[type] ?? "#888" } as CSSProperties}>
      {type}
    </span>
  );
}

export const GENDER_LABELS = { male: "♂ Male", female: "♀ Female" };

const CATEGORY_LABELS = { physical: "Phys.", special: "Spec.", status: "Status" };

/** Bar colour by stat value, from red (low) to teal (very high). */
function statColor(value: number): string {
  if (value < 50) return "#e05d44";
  if (value < 80) return "#f0a030";
  if (value < 100) return "#e3c933";
  if (value < 130) return "#7ac74c";
  return "#3fb5a5";
}

function BaseStats({ stats }: { stats: number[] }) {
  return (
    <div className="base-stats">
      {stats.map((value, index) => (
        <div key={STAT_NAMES[index]} className="base-stat">
          <span className="base-stat-name">{STAT_NAMES[index]}</span>
          <span className="base-stat-value">{value}</span>
          <span className="base-stat-bar">
            <span style={{ width: `${Math.min(100, (value / 200) * 100)}%`, background: statColor(value) }} />
          </span>
        </div>
      ))}
      <div className="base-stat base-stat-total">
        <span className="base-stat-name">Total</span>
        <span className="base-stat-value">{stats.reduce((a, b) => a + b, 0)}</span>
      </div>
    </div>
  );
}

/** One row of a moves table: name, type, category, power, accuracy, PP. */
function MoveRow({ name, info, level }: { name: string; info: MoveInfo | undefined; level?: number }) {
  return (
    <tr>
      {level !== undefined && <td className="move-level">{level === 0 ? "Evo" : level}</td>}
      <td className="move-name">{name}</td>
      <td>{info && <TypePill type={info.type} />}</td>
      <td className="move-meta">{info && CATEGORY_LABELS[info.category]}</td>
      <td className="move-meta">{info?.power ?? "—"}</td>
      <td className="move-meta">{info?.accuracy ?? "—"}</td>
      <td className="move-meta">{info?.pp ?? ""}</td>
    </tr>
  );
}

function MovesTable({ moves, dex, levels }: { moves: string[]; dex: Dex; levels?: number[] }) {
  if (moves.length === 0) return <p className="info-empty">None.</p>;
  return (
    <table className="moves-table">
      <thead>
        <tr>
          {levels && <th>Lv.</th>}
          <th>Move</th>
          <th>Type</th>
          <th>Cat.</th>
          <th>Pow.</th>
          <th>Acc.</th>
          <th>PP</th>
        </tr>
      </thead>
      <tbody>
        {moves.map((move, index) => (
          <MoveRow key={`${move}-${index}`} name={move} info={dex.moves[move]} level={levels?.[index]} />
        ))}
      </tbody>
    </table>
  );
}

// ---------- Trainer's Pokémon ----------

/** A trainer's Pokémon's actual stats at its level, as exact numbers or ranges. */
export function memberStats(dex: Dex, trainerStats: TrainerStats | null, member: TeamMember): [number, number][] | null {
  const entry = findSpecies(dex, member.species);
  if (!entry || !trainerStats) return null;
  return statRanges(entry.stats, {
    level: member.level,
    generation: dex.generation,
    ivs: ivRanges(trainerStats, member.ivs),
    nature: member.nature,
    species: member.species,
  });
}

/** "Modest (+SpA −Atk)", "Random", "Unknown", or null before Gen 3. */
export function natureLabel(member: TeamMember, trainerStats: TrainerStats | null): string | null {
  if (!trainerStats || trainerStats.natures === "none") return null;
  if (member.nature) {
    const effect = natureEffect(member.nature);
    return effect ? `${member.nature} (${effect})` : member.nature;
  }
  return trainerStats.natures === "random" ? "Random" : "Unknown";
}

function TrainerMemberInfo({ dex, entry, member, trainerStats }: {
  dex: Dex;
  entry: DexSpecies;
  member: TeamMember;
  trainerStats: TrainerStats | null;
}) {
  const stats = memberStats(dex, trainerStats, member);
  const nature = natureLabel(member, trainerStats);
  const ivs = trainerStats && ivRanges(trainerStats, member.ivs);
  const ivLabel = dex.generation <= 2 ? "DVs" : "IVs";
  const sameIvs = ivs && ivs.every(([a, b]) => a === ivs[0][0] && b === ivs[0][1]);

  return (
    <section className="info-section info-trainer">
      <h4>Trainer's Pokémon</h4>
      <dl className="info-facts">
        <dt>Level</dt>
        <dd>{member.level}</dd>
        {member.item && (
          <>
            <dt>Item</dt>
            <dd>
              <ItemLabel item={member.item} />
            </dd>
          </>
        )}
        {member.ability && (
          <>
            <dt>Ability</dt>
            <dd title={dex.abilities[member.ability]}>{member.ability}</dd>
          </>
        )}
        {nature && (
          <>
            <dt>Nature</dt>
            <dd>{nature}</dd>
          </>
        )}
        {ivs && (
          <>
            <dt>{ivLabel}</dt>
            <dd>{sameIvs ? formatRange(ivs[0]) : ivs.map((r, i) => `${STAT_NAMES[i]} ${formatRange(r)}`).join(" · ")}</dd>
          </>
        )}
        <dt>EVs</dt>
        <dd>0</dd>
        <dt>Gender</dt>
        <dd>{member.gender ? GENDER_LABELS[member.gender] : `Unknown (${genderText(entry.genderRate)})`}</dd>
      </dl>

      {stats && (
        <table className="stats-table">
          <thead>
            <tr>
              <th />
              {STAT_NAMES.map((name) => (
                <th key={name}>{name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>Base</th>
              {entry.stats.map((value, i) => (
                <td key={i}>{value}</td>
              ))}
            </tr>
            <tr>
              <th>Lv. {member.level}</th>
              {stats.map((range, i) => (
                <td key={i}>
                  <strong>{formatRange(range)}</strong>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      )}
      {trainerStats && <p className="info-note">{trainerStats.note}</p>}

      {member.moves && (
        <>
          <h4>Moves</h4>
          <MovesTable moves={member.moves} dex={dex} />
        </>
      )}
    </section>
  );
}

// ---------- The panel ----------

type LearnsetTab = "level" | "machine" | "tutor" | "egg";
const LEARNSET_TABS: [LearnsetTab, string][] = [
  ["level", "Level up"],
  ["machine", "TM / HM"],
  ["tutor", "Tutor"],
  ["egg", "Egg"],
];

interface PanelProps {
  dex: Dex;
  datasetId: string;
  target: InfoTarget;
  trainerStats: TrainerStats | null;
  onClose: () => void;
}

/** Slide-over panel with a species' Pokédex entry, learnset and (for a trainer's Pokémon) its build. */
function PokemonInfoPanel({ dex, datasetId, target, trainerStats, onClose }: PanelProps) {
  const entry = findSpecies(dex, target.species);
  const name = entry ? Object.keys(dex.species).find((n) => dex.species[n] === entry)! : target.species;
  const [learnset, setLearnset] = useState<Learnset | null | "loading">("loading");
  const [tab, setTab] = useState<LearnsetTab>("level");

  // The learnset files are bigger, so they're only loaded when the panel opens.
  useEffect(() => {
    let cancelled = false;
    setLearnset("loading");
    loadLearnset(datasetId, name)
      .then((data) => !cancelled && setLearnset(data))
      .catch(() => !cancelled && setLearnset(null));
    return () => {
      cancelled = true;
    };
  }, [datasetId, name]);

  // Escape closes the panel.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!entry) return null;
  const chances = catchChances(entry.catchRate);
  const percent = (p: number) => `${p >= 0.995 ? 100 : (p * 100).toFixed(1)}%`;

  return (
    <div className="info-overlay" onClick={onClose}>
      <aside
        className="info-panel"
        role="dialog"
        aria-label={`${name} info`}
        // Clicks inside the panel shouldn't reach the overlay, which closes it.
        onClick={(event) => event.stopPropagation()}
        style={{ "--type-1": TYPE_COLORS[entry.types[0]], "--type-2": TYPE_COLORS[entry.types[1] ?? entry.types[0]] } as CSSProperties}
      >
        <header className="info-header">
          <Sprite species={name} size={96} className="info-sprite" />
          <div className="info-title">
            <span className="info-dex">#{String(entry.dex).padStart(3, "0")}</span>
            <h3>{name}</h3>
            <div className="info-types">
              {entry.types.map((type) => (
                <TypePill key={type} type={type} />
              ))}
            </div>
          </div>
          <button className="button-icon" onClick={onClose} aria-label="Close" autoFocus>
            ✕
          </button>
        </header>

        <div className="info-body">
          {target.member && (
            <TrainerMemberInfo dex={dex} entry={entry} member={target.member} trainerStats={trainerStats} />
          )}

          <section className="info-section">
            <h4>Base stats</h4>
            <BaseStats stats={entry.stats} />
          </section>

          {entry.abilities.length > 0 && (
            <section className="info-section">
              <h4>Abilities</h4>
              <ul className="info-abilities">
                {entry.abilities.map(([ability, hidden]) => (
                  <li key={ability}>
                    <strong>{ability}</strong>
                    {hidden && <span className="info-hidden"> Hidden</span>}
                    <span className="info-ability-text">{dex.abilities[ability]}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="info-section">
            <h4>Catching</h4>
            <dl className="info-facts">
              <dt>Catch rate</dt>
              <dd>{entry.catchRate}</dd>
              <dt>Poké Ball</dt>
              <dd title="No status condition. Based on the Gen 3–4 formula; other games differ a little.">
                ≈ {percent(chances.fullHp)} at full HP · {percent(chances.lowHp)} at 1 HP
              </dd>
              <dt>Gender</dt>
              <dd>{genderText(entry.genderRate)}</dd>
            </dl>
          </section>

          <section className="info-section">
            <h4>Learnset</h4>
            <div className="sub-area-tabs" role="tablist">
              {LEARNSET_TABS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  className={`sub-area-tab ${tab === id ? "selected" : ""}`}
                  onClick={() => setTab(id)}
                >
                  {label}
                  {learnset && learnset !== "loading" && ` · ${learnset[id].length}`}
                </button>
              ))}
            </div>
            {learnset === "loading" ? null : learnset === null ? (
              <p className="info-empty">No learnset data.</p>
            ) : tab === "level" ? (
              <MovesTable moves={learnset.level.map(([, m]) => m)} levels={learnset.level.map(([l]) => l)} dex={dex} />
            ) : (
              <MovesTable moves={learnset[tab]} dex={dex} />
            )}
          </section>

          <p className="info-note">
            Data: {dex.source}
            {dex.source.includes("Drayano") &&
              ". TM and tutor moves are the base game's plus the docs' additions; custom move changes aren't included."}
          </p>
        </div>
      </aside>
    </div>
  );
}

/** A one-glance summary of a species (types, base stats, abilities, catch chance) with a link to the full panel. */
export function SpeciesSummary({ species }: { species: string }) {
  const { dex, show } = usePokemonInfo();
  const entry = dex && findSpecies(dex, species);
  if (!dex || !entry) return null;
  const name = Object.keys(dex.species).find((n) => dex.species[n] === entry)!;
  const chances = catchChances(entry.catchRate);
  return (
    <div className="species-summary">
      <div className="species-summary-head">
        <Sprite species={name} size={48} />
        <strong>{name}</strong>
        {entry.types.map((type) => (
          <TypePill key={type} type={type} />
        ))}
        <button type="button" className="button-link" onClick={() => show({ species: name })}>
          Full info & learnset →
        </button>
      </div>
      <p className="team-member-stats">
        {entry.stats.map((value, i) => (
          <span key={i}>
            <span className="stat-name">{STAT_NAMES[i]}</span> {value}
          </span>
        ))}
        <span>
          <span className="stat-name">Total</span> {entry.stats.reduce((a, b) => a + b, 0)}
        </span>
      </p>
      <p className="team-member-details">
        {entry.abilities.length > 0 && `${entry.abilities.map(([a, hidden]) => (hidden ? `${a} (H)` : a)).join(" / ")} · `}
        Catch rate {entry.catchRate} (≈ {(chances.fullHp * 100).toFixed(1)}% at full HP) · {genderText(entry.genderRate)}
      </p>
    </div>
  );
}
