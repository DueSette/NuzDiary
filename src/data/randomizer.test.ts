// Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Dex } from "./dex.ts";
import type { Area } from "./encounterData.ts";
import type { Milestone } from "./milestones.ts";
import { randomizedAreas, randomizedDetails, randomizedDex, randomizedIn, randomizedMilestones } from "./randomizer.ts";

const areas: Area[] = [
  { id: "starter", name: "Starter", encounters: [{ species: "Treecko", method: "gift", minLevel: 5, maxLevel: 5 }] },
  {
    id: "route-119", name: "Route 119",
    encounters: [
      { species: "Oddish", method: "walk" }, { species: "Tropius", method: "walk" },
      { species: "Castform", method: "gift" }, { species: "Seedot", method: "surf", postGame: true },
    ],
  },
];
const battle: Milestone = {
  id: "r1", name: "May", kind: "rival", location: "Route 103", type: "water",
  team: [
    { species: "Mudkip", level: 5, ability: "Torrent", ifStarter: "grass" },
    { species: "Wingull", level: 7, ability: "Keen Eye" },
  ],
};

test("a normal run keeps the very same data", () => {
  const none = randomizedIn({});
  assert.equal(randomizedAreas(areas, none), areas);
  const list = [battle];
  assert.equal(randomizedMilestones(list, none), list);
});

test("areas lose only what was randomized, and keep how it's found", () => {
  const wild = randomizedAreas(areas, new Set(["wild"] as const));
  assert.equal(wild[0], areas[0]);
  assert.deepEqual(wild[1].encounters.map((e) => e.species), ["Castform"]);
  assert.deepEqual(wild[1].unknownMethods, ["walk"]); // not surf: that's only post-game here
  const starters = randomizedAreas(areas, new Set(["starters"] as const));
  assert.deepEqual(starters[0].encounters, []);
  assert.equal(starters[1], areas[1]);
});

test("randomized trainers keep the level cap unless levels changed too", () => {
  const [kept] = randomizedMilestones([battle], randomizedIn({ randomized: ["trainers"] }));
  assert.deepEqual([kept.team, kept.type, kept.aceOnly?.level, kept.teamRandomized], [[], undefined, 7, true]);
  const [hidden] = randomizedMilestones([battle], randomizedIn({ randomized: ["trainers", "trainer-levels"] }));
  assert.equal(hidden.aceOnly, undefined);
  // Levels alone aren't an option: they only count along with the trainers
  assert.equal(randomizedIn({ randomized: ["trainer-levels"] }).size, 0);
});

test("trainers' teams kept: abilities go when randomized, and rivals say they depend on the starter", () => {
  const [m] = randomizedMilestones([battle], new Set(["starters", "abilities"] as const));
  assert.deepEqual(m.team.map((t) => [t.species, t.ability]), [["Mudkip", undefined], ["Wingull", undefined]]);
  assert.match(m.note ?? "", /depends on which starter/);
});

test("area trainers and items", () => {
  const details = { "route-102": { trainers: [{ name: "Youngster Calvin", mons: [["Poochyena", 5]] as [string, number][] }], items: [{ name: "Potion" }] } };
  const trainers = randomizedDetails(details, new Set(["trainers"] as const))["route-102"];
  assert.deepEqual([trainers.trainers[0].mons, trainers.items.length], [[["", 5]], 1]);
  const items = randomizedDetails(details, new Set(["items"] as const))["route-102"];
  assert.deepEqual([items.trainers[0].mons, items.items], [[["Poochyena", 5]], []]);
});

test("the Pokédex loses only what was randomized", () => {
  const dex: Dex = {
    source: "", generation: 3, abilities: {}, moves: {},
    species: { Treecko: { dex: 252, types: ["grass"], stats: [40, 45, 35, 65, 55, 70], abilities: [["Overgrow"]], catchRate: 45, genderRate: 1 } },
  };
  const entry = randomizedDex(dex, new Set(["types"] as const)).species.Treecko;
  assert.deepEqual([entry.types, entry.stats.length, entry.abilities.length], [[], 6, 1]);
  assert.deepEqual(dex.species.Treecko.types, ["grass"]);
});
