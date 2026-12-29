// Opening Cubed Calcs (a separate web page: our damage calcs for some ROM hacks) on a run's fight, with
// its Pokémon.
//
// The link is https://duesette.github.io/cubed-calcs/?game=<id>#nuzdiary=<data>, where <data> is JSON,
// UTF-8, base64url without padding. It's in the fragment (#), so it never reaches a server. The
// calc's src/handoff.ts describes the format. Species, items and moves are sent as the save's own
// numbers: the calc decodes them with the hack's tables, so NuzDiary doesn't need them.
//
// The run says which Pokémon are in the party, the box or dead; the save gives their builds
// (moves, item, IVs, EVs...). They're matched by personality value, which syncs keep on each
// encounter, so only Pokémon matched by a sync are sent.

import { isTauri } from "@tauri-apps/api/core";
import type { SaveData, SavePokemon } from "./saves/types";
import type { Run } from "./types";

export const CUBED_CALCS_URL = "https://duesette.github.io/cubed-calcs/";

export interface CubedCalc {
  /** The calc's ?game= id. Always sent: without it the page opens the last game picked there */
  id: string;
  /** The hack's name, for buttons and messages */
  name: string;
  /** The run's Pokémon can be sent. Not on Complete Fire Red Upgrade hacks, whose saves store Pokémon differently */
  sendsTeam: boolean;
  /** The calc's difficulty for the run's (its own id if not here); null when the calc has no teams for it */
  difficulties?: Record<string, string | null>;
  /** The difficulty of a run that doesn't say, as on its milestones */
  defaultDifficulty?: string;
}

/** Hack id → its calc */
const CALCS: Record<string, CubedCalc> = {
  "inclement-emerald": { id: "inclement", name: "Inclement Emerald", sendsTeam: true },
  "emerald-kaizo": { id: "emeraldkaizo", name: "Emerald Kaizo", sendsTeam: true },
  "radical-red": { id: "radicalred", name: "Radical Red", sendsTeam: false, defaultDifficulty: "normal", difficulties: { "minimal-grinding": "normal" } },
  unbound: { id: "unbound", name: "Unbound", sendsTeam: false, defaultDifficulty: "vanilla", difficulties: { vanilla: null } },
};

/** The run's difficulty in the calc's terms: undefined if it has none, null if the calc doesn't cover it */
function calcDifficulty(run: Run, calc: CubedCalc): string | null | undefined {
  const mode = run.difficulty ?? calc.defaultDifficulty;
  const mapped = mode && calc.difficulties?.[mode];
  return mapped === undefined ? mode : mapped;
}

/** The calc for the run's hack, if it has one with this difficulty's teams */
export function cubedCalcFor(run: Run): CubedCalc | undefined {
  const calc = run.hackId ? CALCS[run.hackId] : undefined;
  return calc && calcDifficulty(run, calc) !== null ? calc : undefined;
}

/** The opposing trainer to select in the calc, matched there by name and team */
export interface CalcTrainer {
  /** e.g. "Roxanne", "Youngster Calvin" */
  name: string;
  location?: string;
  /** A milestone kind (gym-leader, rival...), for route trainers none */
  kind?: string;
  /** The team's species, in NuzDiary's spelling */
  species: string[];
  /** Their levels, in the same order, when fixed (0 for one that scales with the player) */
  levels?: number[];
  double?: boolean;
}

export interface CalcLink {
  url: string;
  /** Pokémon sent */
  sent: number;
  /** Caught Pokémon left out because no sync has matched them to the save yet */
  unmatched: number;
}

const STATE = { team: "party", box: "box", dead: "dead" } as const;

function calcMon(mon: SavePokemon, state: "party" | "box" | "dead") {
  return {
    pid: mon.pid,
    species: mon.rawSpecies ?? mon.speciesId,
    ...(mon.isNicknamed ? { nickname: mon.nickname } : {}),
    level: mon.level,
    nature: mon.nature,
    abilityNum: mon.abilityNum,
    item: mon.heldItem,
    moves: mon.moves,
    ivs: mon.ivs,
    evs: mon.evs,
    state,
  };
}

/** base64url without padding, of the string's UTF-8 bytes */
function base64url(text: string): string {
  let binary = "";
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * The calc link for the run's caught Pokémon, with their builds from `save` (none without one), and
 * optionally a trainer to fight
 */
export function cubedCalcLink(run: Run, calc: CubedCalc, save: SaveData | undefined, trainer?: CalcTrainer): CalcLink {
  if (!calc.sendsTeam) save = undefined;
  const byPid = new Map<number, SavePokemon>();
  for (const mon of save ? [...save.party, ...save.boxes.flat()] : []) byPid.set(mon.pid, mon);
  const caught = run.encounters.filter((e) => e.outcome === "caught");
  // The party in its in-game order first: the calc sends out the first living party member (two in doubles)
  const partyOrder = (pid: number) => {
    const i = save?.party.findIndex((m) => m.pid === pid) ?? -1;
    return i < 0 ? Infinity : i;
  };
  const mons = caught
    .flatMap((e) => {
      const mon = e.pid === undefined ? undefined : byPid.get(e.pid);
      return mon ? [calcMon(mon, STATE[e.status ?? "box"])] : [];
    })
    .sort((a, b) => Number(b.state === "party") - Number(a.state === "party") || partyOrder(a.pid) - partyOrder(b.pid));
  // Trainers scale with the highest level in the player's party
  const partyLevels = save?.party.map((m) => m.level) ?? [];
  const difficulty = calcDifficulty(run, calc);
  const data = {
    v: 1, source: "NuzDiary", game: run.hackId, run: run.name, mons,
    ...(trainer ? { trainer } : {}),
    ...(partyLevels.length ? { playerLevel: Math.max(...partyLevels) } : {}),
    ...(difficulty ? { difficulty } : {}),
  };
  return {
    url: `${CUBED_CALCS_URL}?game=${calc.id}#nuzdiary=${base64url(JSON.stringify(data))}`,
    sent: mons.length,
    unmatched: caught.length - mons.length,
  };
}

// The last save read for each run (a sync or the calc button), so trainer buttons in the browser
// version can send the team without asking for the file each time. Kept in memory only.
const lastSaves = new Map<string, SaveData>();
export const rememberSave = (runId: string, save: SaveData) => lastSaves.set(runId, save);
export const rememberedSave = (runId: string) => lastSaves.get(runId);

/** Opens a link in the default browser: through Tauri's opener in the desktop app. False if the browser blocked it. */
export async function openExternal(url: string): Promise<boolean> {
  if (isTauri()) {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
    return true;
  }
  const tab = window.open(url, "_blank");
  if (tab) tab.opener = null;
  return tab !== null;
}
