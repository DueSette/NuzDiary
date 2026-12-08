import { useState, type CSSProperties } from "react";
import { aceLevel, KIND_LABELS, teamFor, type Milestone, type TeamMember } from "../data/milestones";
import { findSpecies, formatRange, STAT_NAMES } from "../data/dex";
import { TYPE_COLORS } from "../data/pokemonTypes";
import { memberStats, natureLabel, SpeciesLink, TypePill, usePokemonInfo } from "./PokemonInfo";
import { Sprite } from "./Sprite";

interface RunMilestonesProps {
  milestones: Milestone[];
  defeated: string[];
  starter: TeamMember["ifStarter"] | undefined;
  onToggle: (milestoneId: string) => void;
}

/** How many upcoming battles show before "Show all". */
const UPCOMING = 3;

/** The game's major battles in story order: what's next, and what's been beaten. */
export function RunMilestones({ milestones, defeated, starter, onToggle }: RunMilestonesProps) {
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
          {shown.map((milestone) => {
            const team = teamFor(milestone, starter);
            const isDefeated = defeated.includes(milestone.id);
            const isNext = milestones[nextIndex]?.id === milestone.id;
            const isOpen = openId === milestone.id;
            return (
              <li
                key={milestone.id}
                className={`milestone ${isDefeated ? "defeated" : ""} ${isNext ? "next" : ""}`}
                style={{ "--type-1": TYPE_COLORS[milestone.type ?? ""] ?? "transparent" } as CSSProperties}
              >
                <div className="milestone-row">
                  <button
                    className="milestone-check"
                    onClick={() => onToggle(milestone.id)}
                    aria-pressed={isDefeated}
                    title={isDefeated ? "Mark as not beaten" : "Mark as beaten"}
                  >
                    {isDefeated ? "✓" : ""}
                  </button>
                  <button className="milestone-main" onClick={() => setOpenId(isOpen ? null : milestone.id)}>
                    <span className={`milestone-kind kind-${milestone.kind}`}>{KIND_LABELS[milestone.kind]}</span>
                    <strong>{milestone.name}</strong>
                    <span className="milestone-location">{milestone.location}</span>
                    {isNext && <span className="milestone-next">Next</span>}
                    <span className="milestone-cap" title="Highest level on their team: the level cap">
                      Lv. {aceLevel(team)}
                    </span>
                  </button>
                </div>
                {isOpen && <TrainerTeam team={team} />}
              </li>
            );
          })}
        </ol>
      )}
    </section>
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
        const details = [member.item && `@ ${member.item}`, member.ability, nature].filter(Boolean);
        return (
          <div key={index} className="team-member">
            <div className="team-member-head">
              <Sprite species={member.species} size={40} />
              <SpeciesLink species={member.species} member={member}>
                <strong>{member.species}</strong>
              </SpeciesLink>
              {member.gender && (
                <span className={`gender gender-${member.gender}`} title={member.gender}>
                  {member.gender === "male" ? "♂" : "♀"}
                </span>
              )}
              <span className="team-member-level">Lv. {member.level}</span>
              {entry?.types.map((type) => <TypePill key={type} type={type} />)}
            </div>
            {details.length > 0 && <p className="team-member-details">{details.join(" · ")}</p>}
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
