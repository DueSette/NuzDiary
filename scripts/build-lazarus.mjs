// Builds Pokémon Lazarus's encounters (src/data/encounters/lazarus.json) and boss battles
// (src/data/milestones/lazarus.json) from its author's workbook (see lazarus-data.mjs).
//
// Encounters come from its "Location Data" sheet: one row per Pokémon, place, part of the place,
// method, levels and chance (with Day/Night), in story order. Bosses come from "Boss Fights",
// where each Pokémon is a column under its trainer. Leaders pick from pools, numbered 1 (Red),
// 2 (Yellow) and 3 (Blue): "Red, 2x Yellow, Blue" means all the Red ones, two of the Yellow ones
// and all the Blue ones. The export holds the Normal mode teams.

import { writeFileSync } from "node:fs";
import { trainerSprites } from "./trainer-sprites.mjs";
import { clean, hasLazarus, lazarus, LAZARUS_SOURCE, lazarusSpecies } from "./lazarus-data.mjs";

const HACK = "lazarus";
if (!hasLazarus()) {
  console.log("lazarus: no workbook in data-source/hacks/lazarus/, skipped");
  process.exit(0);
}
const sheets = lazarus();
const slug = (name) => name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const unknown = new Set();
const species = (raw) => {
  const found = lazarusSpecies(raw);
  if (!found) unknown.add(raw);
  return found ?? { species: clean(raw) };
};

// ---------- Encounters ----------
const ROD = { "Old Rod": "old-rod", "Good Rod": "good-rod", "Super Rod": "super-rod" };
const starter = { id: "starter", name: "Starter", encounters: [] };
const areas = [starter];
const areaFor = (place) => {
  const name = clean(place);
  let area = areas.find((a) => a.name === name);
  if (!area) areas.push((area = { id: slug(name), name, encounters: [] }));
  return area;
};
const range = (text) => {
  const [min, max = min] = String(text ?? "").split("-").map((n) => Number(n.trim()));
  return Number.isFinite(min) && min > 0 ? { minLevel: min, maxLevel: max } : {};
};

for (const row of sheets.get("Location Data").slice(1)) {
  const [, name, place, part, method, levels, info] = row ?? [];
  if (!name || !place || !["Wild", "Fish", "Surf", "Dive", "Event"].includes(method)) continue;
  const { species: who, form } = species(name);
  const notes = [form && `${form} form`];
  const entry = { species: who, method: "walk" };
  if (method === "Event") {
    if (/Starter/.test(part ?? "")) {
      starter.encounters.push({ species: who, method: "gift", ...range(levels), ...(form && { note: `${form} form` }) });
      continue;
    }
    // Rewards and revived fossils are gifts; the rest (legendaries, Spiritomb) are battles.
    entry.method = /Reward|Fossil|Berries/.test(info ?? "") ? "gift" : "static";
    notes.push(part && clean(part), info && clean(info));
  } else {
    // "20% - Day", "70% - Old Rod", "60%", or for Dive "0.2"
    const [chance, when] = String(info ?? "").split(/\s*-\s*/);
    const rate = chance.endsWith("%") ? Number(chance.slice(0, -1)) : Math.round(Number(chance) * 100);
    if (Number.isFinite(rate) && rate > 0) entry.rate = rate;
    entry.method = method === "Fish" ? ROD[when] ?? "fishing" : method === "Surf" ? "surf" : method === "Dive" ? "seaweed" : "walk";
    if (/^(Day|Night|Morning)$/.test(when ?? "")) notes.push(when);
    if (part) entry.subArea = clean(part);
  }
  Object.assign(entry, range(levels));
  const note = notes.filter(Boolean).join(", ");
  if (note) entry.note = note;
  areaFor(place).encounters.push(entry);
}

writeFileSync(`src/data/encounters/${HACK}.json`, JSON.stringify({ source: LAZARUS_SOURCE, areas }) + "\n");
console.log(`${HACK}.json: ${areas.length} areas, ${areas.reduce((n, a) => n + a.encounters.length, 0)} encounters`);

// ---------- Boss battles ----------
const boss = sheets.get("Boss Fights");
const ROW = { split: 4, trainerType: 5, pool: 6, title: 7, name: 9, level: 10, item: 11, ability: 12, moves: 13 };
const POOLS = { Red: "1", Yellow: "2", Blue: "3" };
const KINDS = { "Gym Leader": "gym-leader", "Team Chimera": "evil-team", "Elite 4": "elite-four", Champion: "champion" };
// Places a battle is at that aren't an area of their own → the area they're in
const PLACES = { "Marmaro Mines": "marmaro-island", "Kaptara West": "kaptara-island" };

const width = Math.max(...boss.filter(Boolean).map((r) => r.length));
const fights = [];
for (let col = 1; col < width; col++) {
  if (boss[ROW.title]?.[col]) fights.push({ col, title: clean(boss[ROW.title][col]), type: boss[ROW.trainerType][col], members: [] });
  const fight = fights.at(-1);
  if (fight && boss[ROW.name]?.[col]) fight.members.push(col);
}

let previous = 0; // battles come in story order: never before the last one's area
const ids = new Map();
const milestones = fights.map(({ title, type, members }) => {
  // "Ourani, Kalami City - 19 | Red, 2x Yellow, Blue | 1x Potion"
  const [who, poolText = "", ...rest] = title.split(/\s*\|\s*/);
  const [, person, place] = who.match(/^(.+?),\s*(.+?)\s*-\s*\d+$/) ?? [, who, ""];
  const double = / \(DB\)$/.test(person);
  const name = person.replace(/ \(DB\)$/, "");
  // How many come from each pool: "2x Yellow" → 2; a pool named without a number → all of it
  const picks = {};
  if (/Red|Yellow|Blue/.test(poolText)) {
    for (const part of poolText.split(",")) {
      const [, count, colour] = part.trim().match(/^(?:(\d+)\s*x\s*)?(Red|Yellow|Blue)$/) ?? [];
      if (colour) picks[POOLS[colour]] = count ? Number(count) : Infinity;
    }
  } else rest.unshift(poolText);
  const inPool = (pool) => members.filter((c) => boss[ROW.pool][c] === pool).length;
  const team = members.map((col) => {
    const { species: who, form } = species(boss[ROW.name][col]);
    const member = { species: who, ...(form && { form }), level: Number(boss[ROW.level][col]) };
    const item = boss[ROW.item][col];
    if (item && item !== "-") member.item = clean(item);
    if (boss[ROW.ability][col]) member.ability = clean(boss[ROW.ability][col]);
    const moves = [0, 1, 2, 3].map((i) => boss[ROW.moves + i]?.[col]).filter((m) => m && m !== "-").map(clean);
    if (moves.length) member.moves = moves;
    const pool = boss[ROW.pool][col];
    const pick = picks[pool] ?? Infinity;
    if (pick < inPool(pool)) member.pool = `${pick} of these ${inPool(pool)}`;
    return member;
  });

  const placeKey = Object.keys(PLACES).find((p) => place.startsWith(p));
  let at = placeKey ? areas.findIndex((a) => a.id === PLACES[placeKey]) : areas.findIndex((a) => place.startsWith(a.name));
  if (at < previous) at = previous;
  previous = at;

  const kind = KINDS[type] ?? (name === "Rania" ? "rival" : "mini-boss");
  const base = slug(`${kind === "gym-leader" ? "gym" : kind}-${name}`);
  const count = (ids.get(base) ?? 0) + 1;
  ids.set(base, count);
  const notes = [double && "Double battle", ...rest].filter(Boolean);
  return {
    id: count > 1 ? `${base}-${count}` : base,
    name,
    sprites: trainerSprites(name, HACK),
    kind,
    location: place,
    afterArea: areas[at].id,
    aceLevel: Math.max(...team.map((m) => m.level)),
    ...(notes.length && { note: notes.join(" · ") }),
    team,
  };
});

const TRAINER_STATS = {
  ivs: [0, 31],
  natures: "unknown",
  note: "From the author's Lazarus Data workbook (Normal mode). Gym Leaders and other bosses pick part of their team from pools: a Pokémon marked \"2 of these 4\" is one of the four, of which two are brought.",
};
writeFileSync(`src/data/milestones/${HACK}.json`, JSON.stringify({ source: LAZARUS_SOURCE, trainerStats: TRAINER_STATS, milestones }) + "\n");
console.log(`${HACK}.json: ${milestones.length} battles`);
if (unknown.size) console.log(`  lazarus: names not in the workbook's Pokémon list: ${[...unknown].join(", ")}`);
