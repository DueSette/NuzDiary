// Opening the Inclement Emerald calculator (a separate web page) with the run's Pokémon.
//
// The link is https://duesette.github.io/inclement-calc/#nuzdiary=<data>, where <data> is JSON,
// UTF-8, base64url without padding. It's in the fragment (#), so it never reaches a server. The
// calc's src/handoff.ts describes the format. Species, items and moves are sent as the save's own
// numbers: the calc decodes them with Inclement's tables, so NuzDiary doesn't need them.
//
// The run says which Pokémon are in the party, the box or dead; the save gives their builds
// (moves, item, IVs, EVs...). They're matched by personality value, which syncs keep on each
// encounter, so only Pokémon matched by a sync are sent.

import { isTauri } from "@tauri-apps/api/core";
import type { SaveData, SavePokemon } from "./saves/types";
import type { Run } from "./types";

export const INCLEMENT_CALC_URL = "https://duesette.github.io/inclement-calc/";

/** Runs the calc understands */
export const opensInInclementCalc = (run: Run) => run.hackId === "inclement-emerald";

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
export function inclementCalcLink(run: Run, save: SaveData | undefined, trainer?: CalcTrainer): CalcLink {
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
  const data = {
    v: 1, source: "NuzDiary", game: "inclement-emerald", run: run.name, mons,
    ...(trainer ? { trainer } : {}),
    ...(partyLevels.length ? { playerLevel: Math.max(...partyLevels) } : {}),
    ...(run.difficulty ? { difficulty: run.difficulty } : {}),
  };
  return {
    url: `${INCLEMENT_CALC_URL}#nuzdiary=${base64url(JSON.stringify(data))}`,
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
