// Randomized runs: what the player's randomizer changed, and hiding the data that's no longer
// true because of it. The original data goes in and a copy without the wrong parts comes out, so
// the rest of the app shows "unknown" the way it does for hacks with gaps in their data.
// Plain functions, no React, so they can be tested with `npm test`.

import type { Run } from "../types.ts";
import type { AreaDetailsData } from "./areaDetails.ts";
import type { Dex } from "./dex.ts";
import type { Area } from "./encounterData.ts";
import type { Milestone, TeamMember } from "./milestones.ts";

/** What a randomizer can change, as saved in Run.randomized */
export type RandomizedPart =
  | "wild"
  | "static"
  | "starters"
  | "trainers"
  | "trainer-levels"
  | "evolutions"
  | "types"
  | "stats"
  | "abilities"
  | "learnsets"
  | "items";

export const RANDOMIZED_PARTS: { id: RandomizedPart; name: string; description: string }[] = [
  { id: "wild", name: "Wild Pokémon", description: "Areas start without a list; what you log fills them in." },
  { id: "static", name: "Gifts and statics", description: "Gift Pokémon, legendaries and others standing in one place." },
  { id: "starters", name: "Starters", description: "Any species counts as your starter." },
  { id: "trainers", name: "Trainers' Pokémon", description: "Battles keep their place and level, without a team." },
  { id: "trainer-levels", name: "Trainers' levels", description: "Also hides battle levels and level caps." },
  { id: "evolutions", name: "Evolutions", description: "A Pokémon can evolve into anything." },
  { id: "types", name: "Types", description: "Hides Pokémon's types and the team's weaknesses." },
  { id: "stats", name: "Base stats", description: "Hides base stats and trainers' stats." },
  { id: "abilities", name: "Abilities", description: "Hides Pokémon's abilities." },
  { id: "learnsets", name: "Learnsets", description: "Hides level-up, TM and tutor moves." },
  { id: "items", name: "Items on the ground", description: "Hides each area's items." },
];

/** Ticked to start with: what nearly every randomized run changes */
export const DEFAULT_RANDOMIZED: RandomizedPart[] = ["wild", "static", "starters", "trainers"];

export type Randomized = ReadonlySet<RandomizedPart>;

const NOTHING: Randomized = new Set();

/** What's randomized in a run; empty for a normal one */
export function randomizedIn(run: Pick<Run, "randomized">): Randomized {
  if (!run.randomized?.length) return NOTHING;
  const parts = new Set(run.randomized);
  // Levels only make sense with the team: without randomized trainers the option isn't offered
  if (!parts.has("trainers")) parts.delete("trainer-levels");
  return parts;
}

/** One of a kind rather than from an area's wild Pokémon */
const STATIC_METHODS = new Set(["gift", "gift-egg", "static", "pokeflute", "squirt-bottle", "wailmer-pail", "devon-scope"]);

/** Areas without the Pokémon that were randomized. How you find them there still holds (Area.unknownMethods). */
export function randomizedAreas(areas: Area[], parts: Randomized): Area[] {
  if (!parts.has("wild") && !parts.has("static") && !parts.has("starters")) return areas;
  return areas.map((area) => {
    const isHidden = (method: string) =>
      parts.has(area.id === "starter" ? "starters" : STATIC_METHODS.has(method) ? "static" : "wild");
    const hidden = area.encounters.filter((e) => isHidden(e.method));
    if (!hidden.length) return area;
    // Post-game-only methods aren't listed: the area's story visit doesn't have them
    const story = hidden.filter((e) => !e.postGame);
    const methods = [...new Set((story.length ? story : hidden).map((e) => e.method))];
    return { ...area, encounters: area.encounters.filter((e) => !isHidden(e.method)), unknownMethods: methods };
  });
}

/** The highest-level member of a team, whichever way its levels are given */
const ace = (team: TeamMember[]) =>
  team.reduce<TeamMember | undefined>(
    (best, m) => (!best || (m.relativeLevel ?? m.level) > (best.relativeLevel ?? best.level) ? m : best),
    undefined,
  );

const RIVAL_NOTE = "This team depends on which starter you picked, so every version of it is listed.";

/** Battles without the teams that were randomized, or without the parts of them that were. */
export function randomizedMilestones(milestones: Milestone[], parts: Randomized): Milestone[] {
  if (!parts.size) return milestones;
  return milestones.map((m) => {
    if (parts.has("trainers")) {
      const best = parts.has("trainer-levels") ? undefined : ace(m.team);
      return {
        ...m,
        team: [],
        type: undefined,
        teamRandomized: true,
        aceOnly: best && { species: "", level: best.level, relativeLevel: best.relativeLevel },
      };
    }
    const strip = (member: TeamMember): TeamMember => ({
      ...member,
      ...(parts.has("abilities") && { ability: undefined }),
      ...(member.builds && parts.has("abilities") && {
        builds: Object.fromEntries(Object.entries(member.builds).map(([key, build]) => [key, { ...build, ability: undefined }])),
      }),
    });
    const team = parts.has("abilities") ? m.team.map(strip) : m.team;
    const dependsOnStarter = parts.has("starters") && m.team.some((member) => member.ifStarter);
    return { ...m, team, note: dependsOnStarter ? [m.note, RIVAL_NOTE].filter(Boolean).join(" ") : m.note };
  });
}

/** Areas' trainers and items without what was randomized: trainers keep their names, and their levels if those held. */
export function randomizedDetails(details: AreaDetailsData, parts: Randomized): AreaDetailsData {
  if (!parts.has("trainers") && !parts.has("items")) return details;
  return Object.fromEntries(
    Object.entries(details).map(([area, { trainers, items }]) => [
      area,
      {
        trainers: parts.has("trainers")
          ? trainers.map((t) => ({
              ...t,
              mons: parts.has("trainer-levels") ? [] : t.mons.map(([, level]): [string, number] => ["", level]),
            }))
          : trainers,
        items: parts.has("items") ? [] : items,
      },
    ]),
  );
}

/** The Pokédex without what was randomized. Empty types, stats and abilities read as unknown. */
export function randomizedDex(dex: Dex, parts: Randomized): Dex {
  if (!parts.has("types") && !parts.has("stats") && !parts.has("abilities")) return dex;
  return {
    ...dex,
    species: Object.fromEntries(
      Object.entries(dex.species).map(([name, entry]) => [
        name,
        {
          ...entry,
          ...(parts.has("types") && { types: [] }),
          ...(parts.has("stats") && { stats: [] }),
          ...(parts.has("abilities") && { abilities: [], innates: undefined }),
        },
      ]),
    ),
  };
}
