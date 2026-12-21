// Platinum Kaizo's big battles (rivals, gyms, Team Galactic, Elite Four), from the trainer
// tabs of its community docs (see platinum-kaizo-docs.mjs): their full sets, in story order.
// Its wild Pokémon are built by build-hacks.mjs, its Pokédex by build-dex.mjs, and its other
// trainers go on the roadmap's areas through scripts/area-details/platinum-kaizo.mjs.
//
// Run after build-hacks.mjs and build-dex.mjs: it places battles among the hack's areas and
// spells moves the way its Pokédex does. Writes src/data/milestones/platinum-kaizo.json.

import { readFileSync, writeFileSync } from "node:fs";
import { hasKaizoDocs, KAIZO_BATTLES, KAIZO_SHEET, makeKaizoPlaces, makeMoveNamer, readKaizoTrainers } from "./platinum-kaizo-docs.mjs";
import { trainerSprites } from "./trainer-sprites.mjs";

const ID = "platinum-kaizo";
if (!hasKaizoDocs()) {
  console.log("Skipping Platinum Kaizo: its docs aren't in data-source/hacks/platinum-kaizo/");
  process.exit(0);
}

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const { areas } = read(`src/data/encounters/${ID}.json`);
const moveName = makeMoveNamer(Object.keys(read(`src/data/dex/${ID}.json`).moves));
const SPECIES = new Set(read("src/data/species.json"));

/** "Rotom-Frost" → Rotom, Frost form */
function speciesOf(name) {
  if (SPECIES.has(name)) return { species: name };
  const dash = name.lastIndexOf("-");
  if (dash > 0 && SPECIES.has(name.slice(0, dash))) return { species: name.slice(0, dash), form: name.slice(dash + 1) };
  throw new Error(`Platinum Kaizo: unknown species "${name}"`);
}

// ---------- Where each place in the docs is on the roadmap ----------
const areaIndex = new Map(areas.map((a, i) => [a.id, i]));
const kaizoPlace = makeKaizoPlaces(areas);
// The docs list Floaroma Meadow's wild Pokémon late, but its trainers are on the way to Eterna.
const placeOf = (heading) => (/^Floaroma Meadow/.test(heading) ? ["floaroma-town", "Floaroma Meadow"] : kaizoPlace(heading));

// ---------- The battles ----------
const trainers = readKaizoTrainers();
const STARTERS = { Turtwig: "grass", Chimchar: "fire", Piplup: "water" };

const member = (m) => {
  const { species, form } = speciesOf(m.species);
  return {
    species, ...(form && { form }), level: m.level,
    ...(m.item && { item: m.item }), ...(m.ability && { ability: m.ability }),
    moves: m.moves.map(moveName), ...(m.nature && { nature: m.nature }), ...(m.gender && { gender: m.gender }),
  };
};

/**
 * Barry's teams, one per starter you picked ("Player chose Chimchar"): Pokémon all three share
 * are listed once (with each one's nature and ability under `builds` where they differ), the
 * rest once per starter.
 */
function rivalTeam(variants) {
  const byStarter = variants.map((t) => [STARTERS[t.title.match(/(Turtwig|Chimchar|Piplup)/)[1]], t.mons.map(member)]);
  const team = [];
  const length = Math.max(...byStarter.map(([, mons]) => mons.length));
  for (let i = 0; i < length; i++) {
    const at = byStarter.map(([starter, mons]) => [starter, mons[i]]).filter(([, m]) => m);
    const shared = ({ nature, ability, gender, ...rest }) => JSON.stringify(rest);
    if (at.length === 3 && at.every(([, m]) => shared(m) === shared(at[0][1]))) {
      const { nature, ability, gender, ...rest } = at[0][1];
      const same = at.every(([, m]) => m.nature === nature && m.ability === ability && m.gender === gender);
      team.push(same ? at[0][1] : { ...rest, builds: Object.fromEntries(at.map(([s, m]) => [s, { nature: m.nature, ability: m.ability, gender: m.gender }])) });
    } else {
      for (const [starter, m] of at) team.push({ ...m, ifStarter: starter });
    }
  }
  return team;
}

let reached = 0; // the furthest area the story has reached, as an index into `areas`
const milestones = [
  // The first battle with Barry, on Route 201, isn't in the docs.
  { id: "b1", name: "Barry", sprites: trainerSprites("Barry", ID), kind: "rival", location: "Route 201", afterArea: "route-201", team: [] },
];
let position = 0;
for (const [id, name, kind, refs, shownAt, type] of KAIZO_BATTLES) {
  const found = refs.map((ref) => trainers.find((t) => (typeof ref === "number" ? t.id === ref : t.title.startsWith(ref))));
  if (found.some((t) => !t)) throw new Error(`Platinum Kaizo: ${name} (${refs}) isn't in the docs`);
  // Every trainer up to this battle moves the story on.
  const last = Math.max(...found.map((t) => trainers.indexOf(t)));
  for (; position <= last; position++) {
    const [area] = placeOf(trainers[position].place);
    if (area) reached = Math.max(reached, areaIndex.get(area));
  }
  const [, place] = placeOf(found[0].place);
  milestones.push({
    id, name, sprites: trainerSprites(name, ID), kind, location: shownAt ?? place, afterArea: areas[reached].id,
    ...(type && { type }),
    team: kind === "rival" ? rivalTeam(found) : found.flatMap((t) => t.mons.map(member)),
  });
}

writeFileSync(
  `src/data/milestones/${ID}.json`,
  JSON.stringify({
    source: KAIZO_SHEET,
    trainerStats: {
      ivs: [0, 31],
      natures: "set",
      note: "The docs give each Pokémon's nature, ability, item and moves, but not their IVs, so stats are shown as ranges.",
    },
    milestones,
  }) + "\n",
);
console.log(`${ID} milestones: ${milestones.length} battles`);
