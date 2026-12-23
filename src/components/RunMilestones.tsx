import { defeatedKey, justHappened } from "../celebrations";
import { useState, type CSSProperties } from "react";
import {
  aceLabel,
  FORM_HINT,
  NO_TEAM_HINT,
  KIND_LABELS,
  levelLabel,
  levelsOf,
  RANDOMIZED_TEAM_HINT,
  memberName,
  milestoneName,
  milestoneSprites,
  SCALING_HINT,
  scalesWithPlayer,
  teamFor,
  type Milestone,
  type TeamMember,
} from "../data/milestones";
import { findSpecies, formatRange, STAT_NAMES } from "../data/dex";
import { TYPE_COLORS } from "../data/pokemonTypes";
import { memberStats, natureLabel, SpeciesLink, TypePill, usePokemonInfo } from "./PokemonInfo";
import { Sprite } from "./Sprite";
import { ItemLabel } from "./ItemIcon";
import { TrainerSprite } from "./TrainerSprite";
import { CalcButton } from "./CalcButton";

interface RunMilestonesProps {
  milestones: Milestone[];
  defeated: string[];
  starter: TeamMember["ifStarter"] | undefined;
  /** Who the player is playing as (Hoenn's rival depends on it) */
  playingAs?: string;
  onToggle: (milestoneId: string) => void;
}

/** How many upcoming battles show before "Show all". */
const UPCOMING = 3;

/** The game's major battles in story order: what's next, and what's been beaten. */
export function RunMilestones({ milestones, defeated, starter, playingAs, onToggle }: RunMilestonesProps) {
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const nextIndex = milestones.findIndex((m) => !defeated.includes(m.id));
  const shown = showAll
    ? milestones
    : milestones.filter((m, index) => !defeated.includes(m.id) && index >= nextIndex).slice(0, UPCOMING);
  const done = milestones.filter((m) => defeated.includes(m.id)).length;

  return (
    <section>
      <div className="section-header">
        <h3 className="section-title">
          Milestones · {done}/{milestones.length} beaten
        </h3>
        <button className="button-link" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Show upcoming" : `Show all ${milestones.length}`}
        </button>
      </div>

      {shown.length === 0 ? (
        <p className="empty-state empty-state-small">Every milestone beaten. Congratulations!</p>
      ) : (
        <ol className="milestone-list">
          {shown.map((milestone) => (
            <MilestoneItem
              key={milestone.id}
              milestone={milestone}
              team={teamFor(milestone, starter, playingAs)}
              playingAs={playingAs}
              isDefeated={defeated.includes(milestone.id)}
              isNext={milestones[nextIndex]?.id === milestone.id}
              isOpen={openId === milestone.id}
              onToggle={() => onToggle(milestone.id)}
              onOpen={() => setOpenId(openId === milestone.id ? null : milestone.id)}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

interface MilestoneItemProps {
  milestone: Milestone;
  /** The team for this run (rivals depend on the starter) */
  team: TeamMember[];
  playingAs?: string;
  isDefeated: boolean;
  isNext: boolean;
  isOpen: boolean;
  onToggle: () => void;
  onOpen: () => void;
}

/** One battle: the trainer (click to see their team), then a big "Win" button to mark it beaten. */
export function MilestoneItem({ milestone, team, playingAs, isDefeated, isNext, isOpen, onToggle, onOpen }: MilestoneItemProps) {
  const levels = levelsOf(milestone, team);
  const noTeamHint = milestone.teamRandomized ? RANDOMIZED_TEAM_HINT : NO_TEAM_HINT;
  return (
    <li
      className={`milestone ${isDefeated ? "defeated" : ""} ${isNext ? "next" : ""} ${isDefeated && justHappened(defeatedKey(milestone.id)) ? "just-defeated" : ""}`}
      style={{ "--type-1": TYPE_COLORS[milestone.type ?? ""] ?? "transparent" } as CSSProperties}
    >
      <div className="milestone-row">
        <button className="milestone-main" onClick={onOpen}>
          <TrainerSprite sprites={milestoneSprites(milestone, playingAs)} name={milestoneName(milestone, playingAs)} size={56} />
          <span className={`milestone-kind kind-${milestone.kind}`}>{KIND_LABELS[milestone.kind]}</span>
          <strong>{milestoneName(milestone, playingAs)}</strong>
          <span className="milestone-location">{milestone.location}</span>
          {isNext && <span className="milestone-next">Next</span>}
          <span
            className="milestone-cap"
            title={levels.length === 0 ? noTeamHint : scalesWithPlayer(levels) ? SCALING_HINT : "Highest level on their team: the level cap"}
          >
            {aceLabel(levels)}
          </span>
        </button>
        {team.length > 0 && (
          <CalcButton
            trainer={{
              name: milestoneName(milestone, playingAs),
              location: milestone.location,
              kind: milestone.kind,
              species: team.map((m) => m.species),
              levels: team.map((m) => m.level),
              double: milestoneSprites(milestone, playingAs).length > 1,
            }}
          />
        )}
        <button
          className="milestone-win"
          onClick={onToggle}
          aria-pressed={isDefeated}
          title={isDefeated ? "Beaten! Click to undo" : "Mark this battle as won"}
        >
          <span className="milestone-win-icon" aria-hidden="true">{isDefeated ? "🏆" : "⚔️"}</span>
          <span className="milestone-win-label">{isDefeated ? "Won" : "Win"}</span>
        </button>
      </div>
      {isOpen && milestone.note && <p className="milestone-note">{milestone.note}</p>}
      {isOpen && (team.length > 0 ? <TrainerTeam team={team} /> : <p className="milestone-no-team">{noTeamHint}.</p>)}
    </li>
  );
}

/** A trainer's team: each Pokémon's build, actual stats and moves. Click a name for its full info. */
function TrainerTeam({ team }: { team: TeamMember[] }) {
  const { dex, trainerStats } = usePokemonInfo();
  return (
    <div className="milestone-team">
      {team.map((member, index) => {
        const entry = dex && findSpecies(dex, member.species);
        const stats = dex && memberStats(dex, trainerStats, member);
        const nature = natureLabel(member, trainerStats);
        const details = [member.ability, nature, member.tera && `Tera ${member.tera[0].toUpperCase()}${member.tera.slice(1)}`].filter(Boolean);
        return (
          <div key={index} className="team-member">
            <div className="team-member-head">
              <Sprite species={member.species} size={68} />
              <SpeciesLink species={member.species} member={member}>
                <strong title={member.form ? FORM_HINT : undefined}>{memberName(member)}</strong>
              </SpeciesLink>
              {member.gender && (
                <span className={`gender gender-${member.gender}`} title={member.gender}>
                  {member.gender === "male" ? "♂" : "♀"}
                </span>
              )}
              <span className="team-member-level" title={member.relativeLevel !== undefined ? SCALING_HINT : undefined}>
                {levelLabel(member)}
              </span>
              {!member.form && entry?.types.map((type) => <TypePill key={type} type={type} />)}
            </div>
            {member.pool && (
              <p className="team-member-pool" title="The trainer brings only some of these Pokémon">
                {member.pool}
              </p>
            )}
            {(member.item || details.length > 0) && (
              <p className="team-member-details">
                {member.item && <ItemLabel item={member.item} size={20} />}
                {details.join(" · ")}
              </p>
            )}
            {stats && (
              <p className="team-member-stats">
                {stats.map((range, i) => (
                  <span key={i}>
                    <span className="stat-name">{STAT_NAMES[i]}</span> {formatRange(range)}
                  </span>
                ))}
              </p>
            )}
            {member.moves && (
              <div className="team-member-moves">
                {member.moves.map((move, i) => {
                  const info = dex?.moves[move];
                  return (
                    <span
                      key={i}
                      className="move-chip"
                      style={{ "--type-color": TYPE_COLORS[info?.type ?? ""] ?? "#888" } as CSSProperties}
                      title={info ? `${info.type} · ${info.category}${info.power ? ` · ${info.power} power` : ""}${info.accuracy ? ` · ${info.accuracy}% acc.` : ""}` : undefined}
                    >
                      {move}
                      {info?.power && <span className="move-chip-power">{info.power}</span>}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
