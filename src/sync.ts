// Syncing a run from an in-game save: working out what changed, applying what the player ticks,
// and undoing it. Plain functions, no React, so they can be tested with `npm test`.
//
// Pokémon are matched by their personality value (SavePokemon.pid), kept on the run's encounter
// after the first sync. Before that, a save Pokémon is matched to a caught encounter with no PID
// yet that's the same species or one it evolves from, preferring one with the same nickname (or
// none, when neither has one).
// Run Pokémon missing from the save are left alone: they might have been released or traded.

import evolutions from "./data/evolutions.json" with { type: "json" };
import speciesNames from "./data/species.json" with { type: "json" };
import moveNames from "./data/moveNames.json" with { type: "json" };
import replacedMoves from "./data/replacedMoves.json" with { type: "json" };
import type { Area } from "./data/encounterData.ts";
import type { Milestone } from "./data/milestones.ts";
import { randomizedIn } from "./data/randomizer.ts";
import { EXPANSION_HACKS } from "./saves/expansionSpecies.ts";
import { locationName } from "./saves/locations.ts";
import type { SaveData, SavePokemon } from "./saves/types.ts";
import type { Encounter, LinkedSave, Run, SyncRecord } from "./types.ts";

const EVOLUTIONS: Record<string, string[]> = evolutions;
/** How many past syncs are kept for undo */
const HISTORY_LIMIT = 10;

export const speciesName = (id: number): string => speciesNames[id - 1] ?? `Pokémon #${id}`;

/** Whether `later` is `earlier` evolved (any number of steps) */
function evolvesInto(earlier: string, later: string): boolean {
  const next = EVOLUTIONS[earlier] ?? [];
  return next.includes(later) || next.some((s) => evolvesInto(s, later));
}

/** Every Pokémon in the save, party first */
export function allSavePokemon(save: SaveData): SavePokemon[] {
  return [...save.party, ...save.boxes.flat()];
}

const SAVE_VERSION_NAMES: Record<string, string> = {
  "gold-silver": "Gold/Silver",
  crystal: "Crystal",
  "ruby-sapphire": "Ruby/Sapphire",
  emerald: "Emerald",
  "firered-leafgreen": "FireRed/LeafGreen",
  "diamond-pearl": "Diamond/Pearl",
  platinum: "Platinum",
  "heartgold-soulsilver": "HeartGold/SoulSilver",
  "black-white": "Black/White",
  "black2-white2": "Black 2/White 2",
  "x-y": "X/Y",
  "omegaruby-alphasapphire": "Omega Ruby/Alpha Sapphire",
  "sun-moon": "Sun/Moon",
  "ultrasun-ultramoon": "Ultra Sun/Ultra Moon",
};

/** Names of the ROM hacks a save can be recognised as (see SaveData.detectedHack) */
const DETECTED_HACK_NAMES: Record<string, string> = { "inclement-emerald": "Inclement Emerald" };

/** "Ultra Sun/Ultra Moon", "Inclement Emerald", or "Red/Blue/Yellow" for Gen 1, which can't tell them apart */
export function saveGameLabel(save: Pick<SaveData, "generation" | "version" | "detectedHack">): string {
  if (save.detectedHack) return DETECTED_HACK_NAMES[save.detectedHack] ?? save.detectedHack;
  if (save.version) return SAVE_VERSION_NAMES[save.version] ?? save.version;
  return save.generation === 1 ? "Red/Blue/Yellow" : `Generation ${save.generation}`;
}

/**
 * Why this save doesn't look like it's from the run's game, or null when it does. A ROM hack's
 * run has its base game's id, and hacks keep their base game's save format, except the ones that
 * number their Pokémon their own way, which the save gives away (SaveData.detectedHack).
 */
export function gameMismatch(
  save: SaveData,
  gameId: string,
  generation: number | undefined,
  hack?: { id: string; name: string },
): string | null {
  const label = saveGameLabel(save);
  if (generation !== undefined && save.generation !== generation) {
    return `This save is from ${label} (Generation ${save.generation}), but the run is a Generation ${generation} game.`;
  }
  if (save.version && !save.version.split("-").includes(gameId)) {
    return `This save is from ${label}, a different game from the run's.`;
  }
  if (save.detectedHack !== undefined) {
    // Hacks that keep the original numbering can't be told from their base game, so they expect null
    const expected = hack && EXPANSION_HACKS.has(hack.id) ? hack.id : null;
    if (save.detectedHack && save.detectedHack !== expected) {
      return `This looks like ${/^[AEIOU]/.test(label) ? "an" : "a"} ${label} save. It numbers its Pokémon differently from ${hack ? hack.name : `the original ${SAVE_VERSION_NAMES[save.version ?? ""] ?? "game"}`}, so syncing it into this run would log the wrong species.`;
    }
    if (!save.detectedHack && expected) {
      return `This looks like a save from the original ${label}, not from ${hack!.name}. They number their Pokémon differently, so syncing it into this run would log the wrong species.`;
    }
  }
  return null;
}

/** Fields of the linked save that come from the file itself */
export function linkSave(
  picked: { save: SaveData; fileName: string; path?: string; modifiedAt?: number },
  previous?: LinkedSave,
): LinkedSave {
  const { save, fileName, path, modifiedAt } = picked;
  return {
    ...previous,
    fileName,
    path,
    modifiedAt,
    generation: save.generation,
    version: save.version,
    trainerName: save.trainer.name,
    trainerId: save.trainer.id,
  };
}

/** Why a re-sync looks like a different playthrough, or null */
export function trainerMismatch(save: SaveData, linked: LinkedSave | undefined): string | null {
  if (!linked || (linked.trainerId === save.trainer.id && linked.trainerName === save.trainer.name)) return null;
  return `This save's trainer is ${save.trainer.name} (ID ${save.trainer.id}), but the run was synced from ${linked.trainerName} (ID ${linked.trainerId}). It may be a different playthrough.`;
}

export type SyncChange =
  | { field: "species"; from: string; to: string }
  | { field: "nickname"; from?: string; to: string }
  | { field: "death" };

export type SyncItem =
  | {
      kind: "new";
      /** Stable within one plan, for checkboxes */
      key: string;
      pokemon: SavePokemon;
      species: string;
      /** In a graveyard box */
      dead: boolean;
      /** Caught by someone else (a trade, or a Pokémon from another game) */
      traded: boolean;
    }
  | { kind: "update"; key: string; pokemon: SavePokemon; encounter: Encounter; changes: SyncChange[] };

export interface SyncPlan {
  items: SyncItem[];
  /** Encounter id → PID, for every match: kept even if nothing is ticked */
  links: Map<string, number>;
  /** Pokémon that matched and have nothing new */
  unchanged: number;
  /** Every Pokémon in the save, by PID: their party slot, level and moves follow the save at each sync */
  saveMons: Map<number, SavePokemon>;
  /** The save's party, by PID, in slot order */
  party: number[];
}

/** The linked save's graveyard boxes, including runs that kept a single one */
export function graveyardBoxesOf(linked: LinkedSave | undefined): number[] {
  if (linked?.graveyardBoxes) return linked.graveyardBoxes;
  return linked?.graveyardBox ? [linked.graveyardBox] : [];
}

export function planSync(run: Run, save: SaveData, graveyardBoxes: number[]): SyncPlan {
  const caught = run.encounters.filter((e) => e.outcome === "caught");
  const claimed = new Set<string>();
  const items: SyncItem[] = [];
  const links = new Map<string, number>();
  let unchanged = 0;
  // Randomized evolutions can turn anything into anything. A run Pokémon whose species is gone from
  // the save is then found by its nickname, or by where it was caught.
  const anyEvolution = randomizedIn(run).has("evolutions");
  const inSave = new Set(allSavePokemon(save).map((p) => speciesName(p.speciesId)));

  allSavePokemon(save).forEach((pokemon, index) => {
    const species = speciesName(pokemon.speciesId);
    const dead = pokemon.place.kind === "box" && graveyardBoxes.includes(pokemon.place.box);
    const key = `${index}:${pokemon.pid}`;

    const unclaimed = (e: Encounter) => !claimed.has(e.id);
    const sameLine = (e: Encounter) => e.pid === undefined && (e.species === species || (!anyEvolution && evolvesInto(e.species, species)));
    const nickname = pokemon.isNicknamed ? pokemon.nickname : undefined;
    const encounter =
      caught.find((e) => unclaimed(e) && e.pid === pokemon.pid) ??
      caught.find((e) => unclaimed(e) && sameLine(e) && (e.nickname || undefined) === nickname) ??
      caught.find((e) => unclaimed(e) && sameLine(e)) ??
      (anyEvolution ? evolvedAtRandom(caught.filter((e) => unclaimed(e) && e.pid === undefined && !inSave.has(e.species)), pokemon, nickname, save) : undefined);

    if (!encounter) {
      items.push({ kind: "new", key, pokemon, species, dead, traded: pokemon.otId !== save.trainer.id });
      return;
    }
    claimed.add(encounter.id);
    links.set(encounter.id, pokemon.pid);
    const changes: SyncChange[] = [];
    if (encounter.species !== species) changes.push({ field: "species", from: encounter.species, to: species });
    if (nickname !== undefined && encounter.nickname !== nickname) changes.push({ field: "nickname", from: encounter.nickname, to: nickname });
    if (dead && encounter.status !== "dead") changes.push({ field: "death" });
    if (changes.length) items.push({ kind: "update", key, pokemon, encounter, changes });
    else unchanged++;
  });
  const saveMons = new Map(allSavePokemon(save).map((p) => [p.pid, p]));
  return { items, links, unchanged, saveMons, party: save.party.map((p) => p.pid) };
}

/** The run Pokémon this one probably was before a randomized evolution: same nickname, else caught at the same place. */
function evolvedAtRandom(candidates: Encounter[], pokemon: SavePokemon, nickname: string | undefined, save: SaveData): Encounter | undefined {
  const named = nickname && candidates.find((e) => e.nickname === nickname);
  if (named) return named;
  const place = metLocationName(save, pokemon);
  if (!place) return undefined;
  const keys = [placeKey(place), placeKey(withoutPart(place))];
  // One with another nickname is another Pokémon
  return candidates.find((e) => keys.includes(placeKey(e.location)) && (!e.nickname || !nickname));
}

/**
 * A save Pokémon's moves by name. The games' move numbers match PokéAPI's up to Gen 7, except
 * where a hack put a new move in an old one's place.
 */
export const moveNamesOf = (pokemon: SavePokemon, hackId?: string) => {
  const replaced = (replacedMoves as Record<string, Record<string, string>>)[hackId ?? ""];
  return pokemon.moves.map((m) => replaced?.[m] ?? (moveNames as string[])[m - 1]).filter((name): name is string => !!name);
};

/**
 * What a synced Pokémon takes from the save without being asked: its level, its moves, and
 * whether it's in the party (and in which slot) or the box. The dead stay dead.
 */
function followSave(encounter: Encounter, plan: SyncPlan, hackId?: string): Encounter {
  const pokemon = encounter.pid === undefined ? undefined : plan.saveMons.get(encounter.pid);
  if (!pokemon) return encounter;
  const next: Encounter = { ...encounter, currentLevel: pokemon.level, moves: moveNamesOf(pokemon, hackId) };
  if (next.status === "dead") return next;
  const slot = plan.party.indexOf(pokemon.pid);
  return slot >= 0 ? { ...next, status: "team", slot } : { ...next, status: "box", slot: undefined };
}

/** Whether an item starts ticked: everything but Pokémon someone else caught or left out before */
export const tickedByDefault = (item: SyncItem, linked: LinkedSave | undefined) =>
  item.kind === "update" || (!item.traded && !linked?.leftOut?.includes(item.pokemon.pid));

/** Where a new Pokémon was caught, picked by the player in the review */
export interface CaughtAt {
  location: string;
  areaId?: string;
}

export const UNKNOWN_LOCATION = "Unknown location";

/** Where the save says a Pokémon was met, as a place name (Gen 1 saves don't say) */
export function metLocationName(save: Pick<SaveData, "generation" | "version">, pokemon: SavePokemon): string | undefined {
  return pokemon.metLocation === undefined ? undefined : locationName(save, pokemon.metLocation);
}

/** "Team Magma Hideout" and "Magma Hideout", "Mt. Pyre" and "MT PYRE" compare equal */
const placeKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/\(underwater\)/, "")
    .replace(/^team /, "")
    .replace(/[^a-z0-9]/g, "");

/** "Route 1 (Vaniville Pathway)" → "Route 1"; Entralink's copies of places aren't the places */
const withoutPart = (place: string) => (/\(Entralink\)$/.test(place) ? place : place.replace(/\s*\([^)]*\)$/, ""));

/**
 * Where each new Pokémon was probably caught, for the review to start from:
 * - the run's Starter area for the player's own starter (the save says where it was received,
 *   usually the first route), if the run hasn't logged one yet;
 * - else the run's area with the name of the place the save says it was met;
 * - else just that place's name, when the game's data has no such area.
 */
export function suggestCaughtAt(items: SyncItem[], save: SaveData, areas: Area[], run: Run): Record<string, CaughtAt> {
  const byPlace = new Map(areas.map((a) => [placeKey(a.name), a]));
  const starter = areas.find((a) => a.id === "starter");
  let starterFree = !!starter && !run.encounters.some((e) => e.areaId === starter.id);
  const areaOf = (place: string) => byPlace.get(placeKey(place)) ?? byPlace.get(placeKey(withoutPart(place)));
  const randomStarter = starterFree && randomizedIn(run).has("starters") ? findRandomStarter(items, save, starter!, areaOf) : undefined;
  const suggestions: Record<string, CaughtAt> = {};
  for (const item of items) {
    if (item.kind !== "new") continue;
    const isStarter =
      starterFree &&
      !item.traded &&
      (randomizedIn(run).has("starters")
        ? item.key === randomStarter
        : starter!.encounters.some((e) => e.species === item.species || evolvesInto(e.species, item.species)));
    if (isStarter) {
      starterFree = false;
      suggestions[item.key] = { location: starter!.name, areaId: starter!.id };
      continue;
    }
    const place = metLocationName(save, item.pokemon);
    if (!place) continue;
    // "Route 1 (Vaniville Pathway)", "Victory Road (Kalos)": the roadmap may just say "Route 1"
    const area = areaOf(place);
    suggestions[item.key] = area ? { location: area.name, areaId: area.id } : { location: place };
  }
  return suggestions;
}

/**
 * The player's starter when it can be any species: the one Pokémon met at the starters' level
 * somewhere no wild Pokémon has that level. undefined when none or several fit, so the player says.
 */
function findRandomStarter(items: SyncItem[], save: SaveData, starter: Area, areaOf: (place: string) => Area | undefined): string | undefined {
  const level = starter.encounters.find((e) => e.minLevel !== undefined)?.minLevel ?? 5;
  const fits = items.filter((item) => {
    if (item.kind !== "new" || item.traded || item.pokemon.metLevel !== level) return false;
    const place = metLocationName(save, item.pokemon);
    const area = place && areaOf(place);
    // No levels in the data (some hacks): can't tell it from a wild one
    return !area || !area.encounters.some((e) => e.minLevel === undefined || (e.minLevel <= level && level <= (e.maxLevel ?? e.minLevel)));
  });
  return fits.length === 1 ? fits[0].key : undefined;
}

export function summarize(items: SyncItem[]): string {
  const count = (test: (i: SyncItem) => boolean) => items.filter(test).length;
  const parts = [
    [count((i) => i.kind === "new"), "new Pokémon", "new Pokémon"],
    [count((i) => i.kind === "update" && i.changes.some((c) => c.field === "species")), "evolved", "evolved"],
    [count((i) => i.kind === "update" && i.changes.some((c) => c.field === "nickname")), "renamed", "renamed"],
    [count((i) => i.kind === "update" && i.changes.some((c) => c.field === "death")), "died", "died"],
  ] as const;
  const text = parts.filter(([n]) => n > 0).map(([n, label]) => `${n} ${label}`);
  return text.length ? text.join(", ") : "Nothing new";
}

/**
 * The battles the save's badges say are won and the run doesn't have yet, in story order:
 * - each gym leader whose badge the save has (the run's gyms in order, one per badge; when the
 *   counts differ, the first gyms, one per badge earned);
 * - every other battle listed before the latest of those gyms, since the story passes them on
 *   the way.
 * Saves don't name the trainers beaten, so the review lets the player untick any of these (an
 * optional boss they skipped, say).
 */
export function battlesWon(save: Pick<SaveData, "badges">, milestones: Milestone[], defeated: string[]): Milestone[] {
  const gyms = milestones.filter((m) => m.kind === "gym-leader");
  const earned = save.badges.filter(Boolean).length;
  if (!earned) return [];
  const won = new Set(
    gyms.length === save.badges.length ? gyms.filter((_, i) => save.badges[i]) : gyms.slice(0, earned),
  );
  let last = -1;
  milestones.forEach((m, i) => won.has(m) && (last = i));
  return milestones.filter(
    (m, i) => !defeated.includes(m.id) && (won.has(m) || i < last),
  );
}

const DEATH_CAUSE = "Found in a graveyard box";

/**
 * The run with the ticked items applied, every match linked by PID, the save recorded as synced,
 * and the encounters as they were kept in the history for undo.
 */
export function applySync(
  run: Run,
  plan: SyncPlan,
  ticked: Set<string>,
  caughtAt: Record<string, CaughtAt | undefined>,
  linked: LinkedSave,
  now = new Date(),
  battles?: { won: string[]; milestones: Milestone[] },
): Run {
  const chosen = plan.items.filter((i) => ticked.has(i.key));
  const updates = new Map(chosen.flatMap((i) => (i.kind === "update" ? [[i.encounter.id, i] as const] : [])));

  const encounters: Encounter[] = run.encounters.map((e) => {
    const pid = plan.links.get(e.id);
    const item = updates.get(e.id);
    if (pid === undefined && !item) return e;
    let next: Encounter = { ...e, pid: pid ?? e.pid };
    for (const change of item?.changes ?? []) {
      if (change.field === "species") next = { ...next, species: change.to, evolvedFrom: [...(next.evolvedFrom ?? []), next.species] };
      if (change.field === "nickname") next = { ...next, nickname: change.to };
      if (change.field === "death") next = { ...next, status: "dead", slot: undefined, death: { location: "", cause: DEATH_CAUSE } };
    }
    return followSave(next, plan, run.hackId);
  });

  for (const item of chosen) {
    if (item.kind !== "new") continue;
    const where = caughtAt[item.key];
    encounters.push(followSave({
      id: crypto.randomUUID(),
      location: where?.location || UNKNOWN_LOCATION,
      areaId: where?.areaId,
      species: item.species,
      level: item.pokemon.metLevel || item.pokemon.level,
      outcome: "caught",
      nickname: item.pokemon.isNicknamed ? item.pokemon.nickname : undefined,
      status: item.dead ? "dead" : "box",
      death: item.dead ? { location: "", cause: DEATH_CAUSE } : undefined,
      pid: item.pokemon.pid,
    }, plan, run.hackId));
  }

  const leftOut = new Set(linked.leftOut);
  for (const item of plan.items) {
    if (item.kind !== "new") continue;
    if (ticked.has(item.key)) leftOut.delete(item.pokemon.pid);
    else leftOut.add(item.pokemon.pid);
  }

  const record: SyncRecord = { at: now.toISOString(), fileName: linked.fileName, summary: summarize(chosen), before: run.encounters };
  const before = run.defeated ?? [];
  const newlyWon = battles?.won.filter((id) => !before.includes(id)) ?? [];
  let progress: Partial<Run> = {};
  if (battles && newlyWon.length) {
    const defeated = [...before, ...newlyWon];
    record.summary = [chosen.length ? record.summary : "", `${newlyWon.length} battle${newlyWon.length === 1 ? "" : "s"} won`].filter(Boolean).join(", ");
    record.defeatedBefore = before;
    record.badgesBefore = run.badges ?? 0;
    // Badges follow beaten gyms, as when they're ticked by hand
    const badges = battles.milestones.filter((m) => m.kind === "gym-leader" && defeated.includes(m.id)).length;
    progress = { defeated, badges };
  }
  return {
    ...run,
    ...progress,
    encounters,
    save: { ...linked, leftOut: leftOut.size ? [...leftOut] : undefined, syncedAt: record.at },
    syncHistory: [...(run.syncHistory ?? []), record].slice(-HISTORY_LIMIT),
  };
}

/** The run as it was before its last sync. The linked save stays linked. */
export function undoLastSync(run: Run): Run {
  const history = run.syncHistory ?? [];
  const last = history[history.length - 1];
  if (!last) return run;
  const rest = history.slice(0, -1);
  return {
    ...run,
    encounters: last.before,
    ...(last.defeatedBefore && { defeated: last.defeatedBefore, badges: last.badgesBefore }),
    syncHistory: rest,
    save: run.save && { ...run.save, syncedAt: rest[rest.length - 1]?.at },
  };
}

/** "12 Dec, 16:40" */
export function formatSyncTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
