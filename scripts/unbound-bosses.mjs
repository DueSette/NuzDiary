// Unbound's boss teams on Difficult, Expert and Insane, from the community's Pokémon Unbound
// 2.1.1.1 Trainers Doc (one Google Sheet per difficulty, linked from the doc's intro sheet;
// credits in CREDITS.md). Every boss is a block of rows: its name, then its Pokémon in columns
// with their level at the level cap ("Minimum Level" for a few late ones), ability, held item, moves, nature and EVs. Partners' teams
// (tag battles) come after a blank column and are left out.
//
//   data-source/hacks/unbound/bosses/{difficult,expert,insane}.xlsx   (git-ignored)
//
// build-milestones.mjs builds each mode's milestones from Vanilla's (nuzlocke.app's): every
// battle gets the team of the doc's boss whose Pokémon best match it, in the same story order.

import { existsSync, readFileSync } from "node:fs";
import { readXlsx } from "./xlsx-text.mjs";

export const UNBOUND_MODES = ["difficult", "expert", "insane"];
const file = (mode) => `data-source/hacks/unbound/bosses/${mode}.xlsx`;
export const haveUnboundDocs = () => UNBOUND_MODES.every((mode) => existsSync(file(mode)));

// The tabs to look in for each kind of battle
const TABS = {
  "gym-leader": ["Gym Leaders"],
  "mini-boss": ["Gym Leaders", "Other Bosses", "Mega Trainers"],
  "elite-four": ["Pokemon League"],
  champion: ["Pokemon League"],
  rival: ["Rival"],
  "evil-team": ["Team Shadow Bosses", "Team Light Of Ruin Bosses"],
};
const STAT_ROWS = ["HP EVs", "Attack EVs", "Defense EVs", "Special Attack EVs", "Special Defense EVs", "Speed EVs"];
// The Rival tab has the rival's team for each starter the player chose, side by side. The rival
// has the one the player didn't pick that comes next; nuzlocke.app's (Vanilla's) teams mark those
// Pokémon by "starter type": Larvitar fire, Gible water, Beldum grass.
const RIVAL_STARTER = { GIBLE: "fire", BELDUM: "water", LARVITAR: "grass" };
const FORMS = { Alolan: "Alolan", Galarian: "Galarian", Hisuian: "Hisuian" };

const num = (cell) => (cell === null || cell === undefined || cell === "" ? undefined : Number(cell));
const text = (cell) => (typeof cell === "string" ? cell.trim() : cell === null || cell === undefined ? "" : String(cell));

/** "Mega Absol" → {species: "Absol", form: "Mega"}; "Floette [1st lead]" → {species: "Floette"} */
function parseSpecies(raw, speciesNames) {
  let name = text(raw).replace(/\[[^\]]*\]|\([^)]*\)/g, "").trim();
  let form;
  const mega = name.match(/^Mega (.+?)(?: ([XY]))?$/);
  if (mega) [name, form] = [mega[1], mega[2] ? `Mega-${mega[2]}` : "Mega"];
  const primal = name.match(/^Primal (.+)$/);
  if (primal) [name, form] = [primal[1], "Primal"];
  const regional = name.match(/^(Alolan|Galarian|Hisuian) (.+)$/);
  if (regional) [name, form] = [regional[2], FORMS[regional[1]]];
  const lower = name.toLowerCase();
  const species = speciesNames.find((s) => lower === s.toLowerCase())
    ?? speciesNames.find((s) => lower.startsWith(s.toLowerCase() + "-") || lower.startsWith(s.toLowerCase() + " "));
  if (!species) return null;
  const rest = name.slice(species.length).replace(/^[- ]/, "").trim();
  return { species, ...((form || rest) && { form: form ?? rest }) };
}

/** One team from a block's rows, from column `from` until the first empty one. */
function teamAt(rows, from, speciesNames, unknown) {
  const row = (label) => rows.find((r) => new RegExp(`^${label}`, "i").test(text(r[0])));
  const names = row("Pokemon Names");
  if (!names) return [];
  const movesAt = rows.findIndex((r) => /^Moves/i.test(text(r[0])));
  const team = [];
  for (let col = from; text(names[col]); col++) {
    // A leftover column with a name but no level (Big Mo's second Terrakion on Insane) isn't a Pokémon
    if (num(row("(Level at Cap|Minimum Level)")?.[col]) === undefined) continue;
    const parsed = parseSpecies(names[col], speciesNames);
    if (!parsed) { unknown.add(text(names[col])); continue; }
    const moves = movesAt < 0 ? [] : rows.slice(movesAt, movesAt + 4).map((r) => text(r[col])).filter((m) => m && !/default moveset/i.test(m));
    const evs = STAT_ROWS.map((label) => num(row(label)?.[col]) ?? 0);
    // "Pressure → Magic Bounce": the ability before and after Mega Evolving
    const ability = text(row("Ability")?.[col]).split("→").pop().trim();
    const item = text(row("Held Item")?.[col]);
    const nature = text(row("Nature")?.[col]);
    team.push({
      ...parsed,
      level: num(row("(Level at Cap|Minimum Level)")?.[col]),
      ...(item && !/^none$/i.test(item) && { item }),
      ...(ability && { ability }),
      ...(moves.length && { moves }),
      ...(nature && { nature }),
      ...(evs.some(Boolean) && { evs }),
    });
  }
  return team;
}

/** Every boss in a mode's doc: {tab, name, team} (rivals: team members carry ifStarter). */
export function unboundBosses(mode, speciesNames, unknown = new Set()) {
  const bosses = [];
  for (const [tab, rows] of readXlsx(file(mode))) {
    const starts = rows.map((r, i) => (/^(Name|Name \(event\)|Location)$/.test(text(r?.[0])) ? i : -1)).filter((i) => i >= 0);
    starts.forEach((start, n) => {
      const block = rows.slice(start, starts[n + 1] ?? rows.length).map((r) => r ?? []);
      const name = text(block[0][1]);
      if (tab === "Rival") {
        // One group of columns per starter the player chose, as headed in the tab's first rows
        // (only the headers proper, "PLAYER CHOSE GIBLE": each block's last row also names them, in every column)
        const header = rows.slice(0, start + 1).reverse().find((r) => r?.some((c) => /^PLAYER CHOSE \w+$/.test(text(c))));
        const team = [];
        header.forEach((cell, col) => {
          const chose = text(cell).match(/^PLAYER CHOSE (\w+)$/)?.[1];
          if (chose) team.push(...teamAt(block, col, speciesNames, unknown).map((m) => ({ ...m, ifStarter: RIVAL_STARTER[chose] })));
        });
        bosses.push({ tab, name, team: shareCommon(team) });
      } else {
        bosses.push({ tab, name, team: teamAt(block, 1, speciesNames, unknown) });
      }
    });
  }
  return bosses;
}

/** A rival's Pokémon that are the same whatever the player's starter, listed once without ifStarter. */
function shareCommon(team) {
  const key = (m) => JSON.stringify({ ...m, ifStarter: undefined });
  const variants = new Set(team.map((m) => m.ifStarter)).size;
  const counts = new Map();
  for (const m of team) counts.set(key(m), (counts.get(key(m)) ?? 0) + 1);
  const seen = new Set();
  return team.flatMap((m) => {
    if (counts.get(key(m)) < variants) return [m];
    if (seen.has(key(m))) return [];
    seen.add(key(m));
    const { ifStarter, ...shared } = m;
    return [shared];
  });
}

const fold = (name) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * Each battle's boss in a mode's doc, or null when there's none: the first one not used yet, in
 * the tabs for its kind, with the trainer's name in it (rivals: the next one in the Rival tab).
 * The doc lists bosses in story order, like the roadmap, so repeat battles pair up in order.
 */
export function matchBosses(milestones, bosses) {
  const used = new Set();
  return milestones.map((m) => {
    // "Shadow Admin Ivory & Grunt" → "ivory"; "Big Mo" → "mo"
    const person = fold(m.name.replace(/\s*&\s*Grunt$/i, "")).split(/[\s-]+/).pop();
    const boss = bosses.find((b) => (TABS[m.kind] ?? []).includes(b.tab) && !used.has(b)
      && (m.kind === "rival" || new RegExp(`\\b${person}\\b`).test(fold(b.name.replace(/\(.*$/, ""))))); // the trainer, not the note after it
    if (boss) used.add(boss);
    return boss ?? null;
  });
}
