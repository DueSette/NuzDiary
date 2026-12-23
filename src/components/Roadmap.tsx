import { caughtKey, justHappened } from "../celebrations";
import { useEffect, useMemo, useState } from "react";
import { capLevel, loadAreaDetails, signedOffset, trainerLevel, trainerLevelLabel, type AreaDetails, type AreaDetailsData, type AreaItem, type AreaTrainer } from "../data/areaDetails";
import type { Area } from "../data/encounterData";
import { randomizedDetails, type Randomized } from "../data/randomizer";
import { aceLevel, KIND_LABELS, levelsOf, milestoneName, scalesWithPlayer, teamFor, type Milestone, type TeamMember } from "../data/milestones";
import type { Encounter } from "../types";
import { ItemLabel } from "./ItemIcon";
import { distinctLooks, MethodIcon } from "./MethodIcon";
import { SpeciesLink } from "./PokemonInfo";
import { MilestoneItem } from "./RunMilestones";
import { Sprite } from "./Sprite";
import { CalcButton } from "./CalcButton";

interface RoadmapProps {
  /** The game or hack, for its trainers and items per area */
  datasetId: string;
  areas: Area[];
  /** What the run's randomizer changed. `areas` and `milestones` already leave it out. */
  randomized: Randomized;
  /** Species (lower case) that would be a dupe */
  owned: Set<string>;
  milestones: Milestone[];
  defeated: string[];
  encounters: Encounter[];
  starter: TeamMember["ifStarter"] | undefined;
  playingAs?: string;
  onToggleMilestone: (milestoneId: string) => void;
  /** Open the New Encounter page with this area picked */
  onLogEncounter: (areaId: string) => void;
}

/** A stretch of the game: the areas you pass through, then the battle(s) that end it. */
interface Leg {
  areas: Area[];
  battles: Milestone[];
}

/**
 * Splits the game into legs, each ending with the battles that come after its last area.
 * Battles placed before every area form a leg of their own; areas after the last battle
 * (mostly post-game) form the final leg.
 */
function buildLegs(areas: Area[], milestones: Milestone[]): Leg[] {
  const legs: Leg[] = [];
  const opening = milestones.filter((m) => m.afterArea === null);
  if (opening.length) legs.push({ areas: [], battles: opening });
  // Battles whose area isn't in the list (shouldn't happen) go at the end.
  const known = new Set(areas.map((a) => a.id));
  let current: Leg = { areas: [], battles: [] };
  for (const area of areas) {
    current.areas.push(area);
    const battles = milestones.filter((m) => m.afterArea === area.id);
    if (battles.length) {
      legs.push({ ...current, battles });
      current = { areas: [], battles: [] };
    }
  }
  const stray = milestones.filter((m) => m.afterArea !== null && !known.has(m.afterArea ?? ""));
  if (current.areas.length || stray.length) legs.push({ areas: current.areas, battles: stray });
  return legs;
}

/** Whether an encounter happened in an area; ones without an area id go by the place's name */
const isIn = (e: Encounter, area: Area) => e.areaId === area.id || (!e.areaId && e.location.toLowerCase() === area.name.toLowerCase());

/**
 * The whole game in story order: areas with their encounters, and the key battles between
 * them. The leg you're on is open; the others fold away.
 */
export function Roadmap(props: RoadmapProps) {
  const { datasetId, areas, randomized, owned, milestones, defeated, encounters, starter, playingAs, onToggleMilestone, onLogEncounter } = props;
  const legs = buildLegs(areas, milestones);
  // Trainers and items per area: a separate file, so it loads after the roadmap shows.
  const [allDetails, setDetails] = useState<AreaDetailsData | null>(null);
  const details = useMemo(() => allDetails && randomizedDetails(allDetails, randomized), [allDetails, randomized]);
  useEffect(() => {
    let cancelled = false;
    setDetails(null);
    loadAreaDetails(datasetId)
      .then((data) => !cancelled && setDetails(data))
      .catch(() => !cancelled && setDetails(null));
    return () => {
      cancelled = true;
    };
  }, [datasetId]);
  const nextBattle = milestones.find((m) => !defeated.includes(m.id));
  const currentLeg = Math.max(0, legs.findIndex((leg) => leg.battles.some((b) => b.id === nextBattle?.id)));
  // Which legs are open; the current one to start with.
  const [open, setOpen] = useState<Set<number>>(() => new Set([currentLeg]));
  const [openBattle, setOpenBattle] = useState<string | null>(null);
  const toggleLeg = (index: number) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  const encounterIn = (area: Area) => encounters.find((e) => isIn(e, area));

  // The search bar: shows only the areas and battles with something matching what's typed (a
  // place, a Pokémon found there, a trainer or their Pokémon, an item, your own catch's name).
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const has = (text: string | undefined) => !!text && text.toLowerCase().includes(needle);
  /** What in an area matches: null for nothing; "trainers" or "items" to open that panel */
  const areaMatch = (area: Area): AreaMatch => {
    if (!needle) return "area";
    const caught = encounterIn(area);
    if (has(area.name) || area.encounters.some((e) => has(e.species)) || has(caught?.species) || has(caught?.nickname)) return "area";
    const d = details?.[area.id];
    if (d?.trainers.some((t) => has(t.name) || has(t.place) || t.mons.some(([species]) => has(species)))) return "trainers";
    if (d?.items.some((i) => has(i.name))) return "items";
    return null;
  };
  /** Whether a battle matches: by its trainer, place or kind ("team" when only by a Pokémon on the team, to open it) */
  const battleMatch = (battle: Milestone): "battle" | "team" | null => {
    if (!needle) return "battle";
    if (has(milestoneName(battle, playingAs)) || has(battle.name) || has(battle.location) || has(KIND_LABELS[battle.kind])) return "battle";
    return teamFor(battle, starter, playingAs).some((m) => has(m.species) || has(m.form)) ? "team" : null;
  };
  let shownLegs = 0;

  return (
    <section className="roadmap">
      <div className="roadmap-search">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search the roadmap: a place, Pokémon, trainer or item"
          aria-label="Search the roadmap"
        />
      </div>
      <div className="section-header">
        <h3 className="section-title">
          Roadmap · {milestones.filter((m) => defeated.includes(m.id)).length}/{milestones.length} battles beaten
        </h3>
      </div>
      <ol className="roadmap-legs">
        {legs.map((leg, index) => {
          const done = leg.battles.length > 0 && leg.battles.every((b) => defeated.includes(b.id));
          const state = done ? "done" : index === currentLeg ? "current" : index < currentLeg ? "skipped" : "upcoming";
          const logged = leg.areas.filter(encounterIn).length;
          // Areas left behind with nothing logged: the player has moved on to a later split.
          // Only where something can be found on foot: water, rods and gifts often come later.
          const isSkipped = (area: Area) =>
            index < currentLeg && !area.postGame && !encounterIn(area) && (area.id === "starter" || reachableOnFoot(area));
          const skipped = leg.areas.filter(isSkipped).length;
          const boss = leg.battles.find((b) => !defeated.includes(b.id)) ?? leg.battles[leg.battles.length - 1];
          const bossTeam = boss && levelsOf(boss, teamFor(boss, starter, playingAs));
          // No fixed cap when the boss scales with the player's team.
          const scaling = bossTeam ? scalesWithPlayer(bossTeam) : false;
          const levelCap = bossTeam && bossTeam.length > 0 && !scaling ? aceLevel(bossTeam) : undefined;
          // While searching, legs show only what matches, and open on their own
          const areaMatches = new Map(leg.areas.map((area) => [area.id, areaMatch(area)]));
          const battleMatches = new Map(leg.battles.map((b) => [b.id, battleMatch(b)]));
          const shownAreas = leg.areas.filter((area) => areaMatches.get(area.id));
          const shownBattles = leg.battles.filter((b) => battleMatches.get(b.id));
          if (needle && !shownAreas.length && !shownBattles.length) return null;
          shownLegs++;
          const isOpen = needle ? true : open.has(index);
          // Folded: a sync's new Pokémon fly into its marker instead of their area (TransferBurst.tsx)
          const inside = isOpen
            ? undefined
            : encounters
                .filter((e) => leg.areas.some((area) => isIn(e, area)))
                .map((e) => e.id)
                .join(" ");
          const title = leg.battles.length
            ? leg.battles.map((b) => milestoneName(b, playingAs)).join(" · ")
            : leg.areas.every((a) => a.postGame)
              ? "Post-game"
              : "Other areas";
          return (
            <li key={index} className={`roadmap-leg leg-${state} ${isOpen ? "open" : ""}`}>
              <button className="leg-header" onClick={() => toggleLeg(index)} aria-expanded={isOpen}>
                <span className="leg-marker" aria-hidden data-transfer-leg={inside}>
                  {done ? "✓" : index + 1}
                </span>
                <span className="leg-title">
                  {leg.battles.length > 0 && <small>{done ? "Beaten" : index === currentLeg ? "Next up" : "Then"}</small>}
                  <strong>{title}</strong>
                </span>
                <span className="leg-summary">
                  {leg.areas.length > 0 && `${logged}/${leg.areas.length} areas logged`}
                  {levelCap !== undefined && ` · Lv. ${levelCap} cap`}
                  {scaling && " · Scales with you"}
                  {skipped > 0 && (
                    <span className="leg-skipped" title="Areas you've moved past without logging an encounter">
                      {" "}
                      · ⚠ {skipped} skipped
                    </span>
                  )}
                </span>
                <span className="leg-chevron" aria-hidden>
                  {isOpen ? "▾" : "▸"}
                </span>
              </button>
              {isOpen && (
                <div className="leg-body">
                  {shownAreas.length > 0 && (
                    <ul className="roadmap-areas">
                      {shownAreas.map((area) => (
                        <AreaStop
                          key={`${area.id}-${needle ? areaMatches.get(area.id) : ""}`}
                          reveal={needle ? areaMatches.get(area.id) : null}
                          area={area}
                          encounter={encounterIn(area)}
                          owned={owned}
                          details={details?.[area.id]}
                          levelCap={levelCap}
                          skipped={isSkipped(area)}
                          onLog={() => onLogEncounter(area.id)}
                        />
                      ))}
                    </ul>
                  )}
                  {shownBattles.length > 0 && (
                    <ol className="milestone-list">
                      {shownBattles.map((battle) => (
                        <MilestoneItem
                          key={battle.id}
                          milestone={battle}
                          team={teamFor(battle, starter, playingAs)}
                          playingAs={playingAs}
                          isDefeated={defeated.includes(battle.id)}
                          isNext={battle.id === nextBattle?.id}
                          isOpen={openBattle === battle.id || battleMatches.get(battle.id) === "team"}
                          onToggle={() => onToggleMilestone(battle.id)}
                          onOpen={() => setOpenBattle(openBattle === battle.id ? null : battle.id)}
                        />
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {needle && shownLegs === 0 && <p className="empty-state empty-state-small">Nothing on the roadmap matches “{query.trim()}”.</p>}
    </section>
  );
}

/** Why an area shows in a search: its name or Pokémon ("area"), or its trainers or items (opened) */
type AreaMatch = "area" | "trainers" | "items" | null;

/** Methods that need nothing but walking around (no Surf, rods, Rock Smash or story gifts). */
const ON_FOOT = new Set(["walk", "wild", "dark-grass", "grass-spots", "cave-spots", "bridge-spots"]);
const reachableOnFoot = (area: Area) =>
  area.encounters.some((e) => ON_FOOT.has(e.method) && !e.postGame) || !!area.unknownMethods?.some((m) => ON_FOOT.has(m));

interface AreaStopProps {
  area: Area;
  /** The run's encounter here, if one's been logged */
  encounter?: Encounter;
  /** Species (lower case) in the evolution line of one already caught, shown faded: catching them would be a dupe */
  owned: Set<string>;
  /** Trainers and items here, when the game has them */
  details?: AreaDetails;
  /** The level cap of the leg this area is on: stronger trainers are for later */
  levelCap?: number;
  /** Nothing logged here, though the player is already on a later split */
  skipped?: boolean;
  /** Found by a search through its trainers or items: start with that panel open */
  reveal?: AreaMatch;
  onLog: () => void;
}

/** One area on the roadmap: how you find Pokémon there, which ones, your encounter, and its trainers and items. */
function AreaStop({ area, encounter, owned, details, levelCap, skipped, reveal, onLog }: AreaStopProps) {
  const [shown, setShown] = useState<"trainers" | "items" | null>(reveal === "trainers" || reveal === "items" ? reveal : null);
  const toggle = (what: "trainers" | "items") => setShown(shown === what ? null : what);
  // Pokémon that only turn up after the story (National Pokédex and the like) are listed apart,
  // unless that's all the area has (then it's in the post-game part of the roadmap anyway).
  const story = area.encounters.filter((e) => !e.postGame);
  const shownNow = story.length > 0 ? story : area.encounters;
  const methods = [...new Set([...shownNow.map((e) => e.method), ...(area.unknownMethods ?? [])])];
  const species = [...new Set(shownNow.map((e) => e.species))];
  const laterSpecies = story.length > 0 ? [...new Set(area.encounters.filter((e) => e.postGame).map((e) => e.species))].filter((name) => !species.includes(name)) : [];
  const trainers = details?.trainers ?? [];
  const items = details?.items ?? [];
  // Trainers above the leg's level cap are met on a later visit (after Surf, or a story event).
  // Teams set relative to the cap scale with it, so they're never "later".
  const isLater = (t: AreaTrainer) => !t.relative && levelCap !== undefined && trainerLevel(t) > levelCap;
  const now = trainers.filter((t) => !isLater(t));
  const later = trainers.filter(isLater);
  const known = now.filter((t) => t.mons.length > 0);
  const levels = known.filter((t) => !t.relative).map(trainerLevel);
  const relativeLevels = known.filter((t) => t.relative === true).map(trainerLevel);
  const partyLevels = known.filter((t) => t.relative === "party").map(trainerLevel);
  const levelSummary = [
    levels.length ? `Lv. ${levelRange(levels)}` : "",
    relativeLevels.length ? capRange(relativeLevels) : "",
    partyLevels.length ? `Your Lv. ${offsetRange(partyLevels)}` : "",
  ]
    .filter(Boolean)
    .join(", ");
  const hidden = items.filter((i) => i.hidden).length;
  return (
    <li
      className={`area-stop ${encounter ? `area-${encounter.outcome}` : "area-loggable"} ${skipped ? "area-skipped" : ""}`}
      // Until something's logged here, the whole area opens New Encounter. Its own buttons (a
      // Pokémon's Pokédex entry, the trainers and items) still do their own thing.
      onClick={
        encounter
          ? undefined
          : (event) => {
              if (!(event.target as Element).closest("button, a, input, select, .area-panel")) onLog();
            }
      }
    >
      <div className="area-stop-head">
        <strong className="area-stop-name">{area.name}</strong>
        <span className="area-stop-methods">
          {distinctLooks(methods, area.name).map(([method, label]) => (
            <MethodIcon key={method} method={method} areaName={area.name} label={label} />
          ))}
        </span>
        {encounter ? (
          <span className={`outcome-pill outcome-${encounter.outcome}`}>
            <span className={justHappened(caughtKey(encounter.id)) ? "just-caught" : undefined} data-transfer-target={encounter.id}>
              <Sprite species={encounter.species} size={34} />
            </span>
            {encounter.outcome === "caught" ? `Caught ${encounter.nickname || encounter.species}` : `Failed · ${encounter.species}`}
          </span>
        ) : (
          <>
            {skipped && (
              <span
                className="area-skipped-tag"
                title="You're past this split with nothing logged here. Log what you found, or it's a missed encounter."
              >
                ⚠ Skipped?
              </span>
            )}
            <button className="button-link area-stop-log" onClick={onLog}>
              + Log encounter
            </button>
          </>
        )}
      </div>
      <div className="area-stop-mons">
        {species.map((name) => (
          <SpeciesLink key={name} species={name} area={area}>
            <span className={`area-mon ${owned.has(name.toLowerCase()) ? "owned" : ""}`} title={owned.has(name.toLowerCase()) ? `${name} (already caught its evolution line)` : name}>
              <Sprite species={name} size={51} />
            </span>
          </SpeciesLink>
        ))}
        {laterSpecies.length > 0 && (
          <span className="area-mons-later" title="Only after the story, e.g. once you have the National Pokédex">
            <span className="area-mons-later-label">Post-game</span>
            {laterSpecies.map((name) => (
              <SpeciesLink key={name} species={name} area={area}>
                <span className={`area-mon ${owned.has(name.toLowerCase()) ? "owned" : ""}`} title={`${name} (post-game)`}>
                  <Sprite species={name} size={51} />
                </span>
              </SpeciesLink>
            ))}
          </span>
        )}
      </div>
      {(trainers.length > 0 || items.length > 0) && (
        <div className="area-stop-chips">
          {trainers.length > 0 && (
            <button className={`area-chip ${shown === "trainers" ? "active" : ""}`} onClick={() => toggle("trainers")} aria-expanded={shown === "trainers"}>
              {now.length > 0 ? [`${now.length} trainer${now.length === 1 ? "" : "s"}`, levelSummary].filter(Boolean).join(" · ") : "Trainers"}
              {later.length > 0 && <span className="area-chip-later"> · {later.length} later</span>}
            </button>
          )}
          {items.length > 0 && (
            <button className={`area-chip ${shown === "items" ? "active" : ""}`} onClick={() => toggle("items")} aria-expanded={shown === "items"}>
              {items.length} item{items.length === 1 ? "" : "s"}
              {hidden > 0 && <span className="area-chip-later"> · {hidden} hidden</span>}
            </button>
          )}
        </div>
      )}
      {shown === "trainers" && (
        <div className="area-panel">
          <TrainerList trainers={now} />
          {later.length > 0 && (
            <>
              <h5 className="area-panel-heading">Later · stronger than this stretch's Lv. {levelCap} cap</h5>
              <TrainerList trainers={later} />
            </>
          )}
        </div>
      )}
      {shown === "items" && (
        <div className="area-panel">
          {byPlace(items).map(([place, list]) => (
            <div key={place ?? ""} className="area-place">
              {place && <h5 className="area-panel-heading">{place}</h5>}
              <ul className="area-items">
                {list.map((item, i) => (
                  <li key={i} className={item.hidden ? "hidden-item" : ""}>
                    <ItemLabel item={item.name} size={22} />
                    {item.hidden && <span className="item-hidden-tag">hidden</span>}
                    {item.note && <span className="item-note">{item.note}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </li>
  );
}

/** "5–7", or "5" when they're all the same */
function levelRange(levels: number[]) {
  const [min, max] = [Math.min(...levels), Math.max(...levels)];
  return min === max ? `${min}` : `${min}–${max}`;
}

/** "Cap −1 to Cap +2", or "Cap" when they're all the same */
function capRange(offsets: number[]) {
  const [min, max] = [Math.min(...offsets), Math.max(...offsets)];
  return min === max ? capLevel(min) : `${capLevel(min)} to ${capLevel(max)}`;
}

/** "−5 to −2", or "−3" when they're all the same (offsets from your party's highest level) */
function offsetRange(offsets: number[]) {
  const [min, max] = [Math.min(...offsets), Math.max(...offsets)];
  return min === max ? signedOffset(min) : `${signedOffset(min)} to ${signedOffset(max)}`;
}

/** Things in the area itself first, then each place within or next to it. */
function byPlace<T extends AreaTrainer | AreaItem>(things: T[]): [string | undefined, T[]][] {
  const groups = new Map<string | undefined, T[]>();
  for (const thing of things) groups.set(thing.place, [...(groups.get(thing.place) ?? []), thing]);
  return [...groups].sort(([a], [b]) => (a === undefined ? -1 : b === undefined ? 1 : 0));
}

/** Trainers with their teams, grouped by where they stand. */
function TrainerList({ trainers }: { trainers: AreaTrainer[] }) {
  return (
    <>
      {byPlace(trainers).map(([place, list]) => (
        <div key={place ?? ""} className="area-place">
          {place && <h5 className="area-panel-heading">{place}</h5>}
          <ul className="area-trainers">
            {list.map((trainer, i) => (
              <li key={i} className="area-trainer">
                <span className="area-trainer-name">
                  {trainer.name}
                  {trainer.note && <small className="area-trainer-note">{trainer.note}</small>}
                </span>
                {/* No species: a randomized team, so there's nothing to open in a calc */}
                {trainer.mons.some(([name]) => name) && <CalcButton trainer={{ name: trainer.name, location: place, species: trainer.mons.map(([name]) => name), levels: trainer.relative ? undefined : trainer.mons.map(([, level]) => level) }} />}
                <span className="area-trainer-team">
                  {trainer.mons.map(([name, level], j) => !name ? (
                    <span key={j} className="area-trainer-mon area-trainer-mon-unknown" title="Randomized">{trainerLevelLabel(trainer, level)}</span>
                  ) : (
                    <SpeciesLink key={j} species={name}>
                      <span className="area-trainer-mon" title={`${name} ${trainer.relative === true ? `at ${capLevel(level)}` : trainerLevelLabel(trainer, level)}`}>
                        <Sprite species={name} size={44} />
                        <small>
                          {trainer.relative === "party"
                            ? signedOffset(level)
                            : trainer.relative
                              ? capLevel(level).replace("Cap ", "").replace(/^Cap$/, "cap")
                              : level}
                        </small>
                      </span>
                    </SpeciesLink>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
