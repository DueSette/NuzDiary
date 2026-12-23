// Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { SaveData, SavePokemon } from "./saves/types.ts";
import type { Area } from "./data/encounterData.ts";
import type { Milestone } from "./data/milestones.ts";
import type { Encounter, Run } from "./types.ts";
import { applySync, battlesWon, gameMismatch, graveyardBoxesOf, linkSave, moveNamesOf, suggestCaughtAt, planSync, tickedByDefault, trainerMismatch, undoLastSync } from "./sync.ts";

const mon = (speciesId: number, pid: number, extra: Partial<SavePokemon> = {}): SavePokemon => ({
  speciesId, pid, nickname: "", isNicknamed: false, level: 20, otName: "Red", otId: 111, moves: [], place: { kind: "party" }, ...extra,
});
const save = (party: SavePokemon[], boxes: SavePokemon[][] = []): SaveData => ({
  generation: 3, version: "emerald", trainer: { name: "May", id: 111 }, badges: [], dexSeen: [], dexCaught: [], party, boxes,
});
const caught = (id: string, species: string, extra: Partial<Encounter> = {}): Encounter => ({
  id, location: "Route 101", species, outcome: "caught", status: "box", ...extra,
});
const run = (encounters: Encounter[]): Run => ({
  id: "r", name: "Run", gameId: "emerald", startedOn: "2026-12-01", status: "active", rules: "", encounters,
});

test("matches by species line first, then by PID, and only lists what changed", () => {
  const r = run([caught("a", "Torchic"), caught("b", "Wurmple", { nickname: "Worm" }), caught("c", "Wurmple")]);
  const s = save([mon(256, 1), mon(266, 2), mon(265, 3, { isNicknamed: true, nickname: "Worm" }), mon(263, 4, { otId: 999 })]);
  const plan = planSync(r, s, []);
  // Combusken is Torchic evolved; the nicknamed Wurmple goes to the encounter with that nickname
  assert.deepEqual([...plan.links], [["a", 1], ["c", 2], ["b", 3]]);
  assert.deepEqual(plan.items.map((i) => [i.kind, i.kind === "update" ? i.changes.map((c) => c.field) : i.traded]), [
    ["update", ["species"]], ["update", ["species"]], ["new", true],
  ]);
  assert.equal(plan.unchanged, 1);
  assert.equal(tickedByDefault(plan.items[2], undefined), false);

  const synced = applySync(r, plan, new Set(plan.items.slice(0, 1).map((i) => i.key)), {}, linkSave({ save: s, fileName: "e.sav" }), new Date("2026-12-12T10:00:00Z"));
  assert.deepEqual(synced.encounters.map((e) => [e.species, e.pid, e.evolvedFrom]), [
    ["Combusken", 1, ["Torchic"]], ["Wurmple", 3, undefined], ["Wurmple", 2, undefined],
  ]);
  assert.equal(synced.save?.syncedAt, "2026-12-12T10:00:00.000Z");
  assert.equal(synced.syncHistory?.[0].summary, "1 evolved");
  // The traded Pokémon left out is remembered, and starts unticked again
  assert.deepEqual(synced.save?.leftOut, [4]);

  // Next time the PIDs decide, even after a release and a new catch of the same species
  const again = planSync(synced, save([mon(256, 1), mon(265, 5)]), []);
  assert.deepEqual([...again.links], [["a", 1]]);
  assert.deepEqual(again.items.map((i) => i.kind), ["new"]);
});

test("new Pokémon and graveyard deaths, then undo", () => {
  const r = run([caught("a", "Mudkip")]);
  const s = save([mon(258, 1)], [[mon(261, 7)], [mon(263, 8, { isNicknamed: true, nickname: "Zig" }), mon(258, 1, { place: { kind: "box", box: 2 } })]]);
  s.boxes[0][0].place = { kind: "box", box: 1 };
  s.boxes[1][0].place = { kind: "box", box: 2 };
  const plan = planSync(r, { ...s, party: [] }, [2]);
  const ticked = new Set(plan.items.map((i) => i.key));
  const key = plan.items.find((i) => i.kind === "new" && i.species === "Poochyena")!.key;
  const synced = applySync(r, plan, ticked, { [key]: { location: "Route 102", areaId: "route-102" } }, linkSave({ save: s, fileName: "e.sav" }));
  assert.deepEqual(synced.encounters.map((e) => [e.species, e.status, e.location, e.nickname]), [
    ["Mudkip", "dead", "Route 101", undefined],
    ["Poochyena", "box", "Route 102", undefined],
    ["Zigzagoon", "dead", "Unknown location", "Zig"],
  ]);
  assert.equal(synced.syncHistory?.[0].summary, "2 new Pokémon, 1 died");
  const undone = undoLastSync(synced);
  assert.deepEqual(undone.encounters, r.encounters);
  assert.equal(undone.save?.syncedAt, undefined);
  assert.equal(undone.save?.fileName, "e.sav");
});

test("several graveyard boxes, and runs that kept a single one", () => {
  const boxed = (box: number, pid: number) => mon(258, pid, { place: { kind: "box", box } });
  const s = save([], [[boxed(1, 1)], [boxed(2, 2)], [boxed(3, 3)]]);
  const plan = planSync(run([]), s, [1, 3]);
  assert.deepEqual(plan.items.map((i) => i.kind === "new" && i.dead), [true, false, true]);
  assert.deepEqual(graveyardBoxesOf({ ...linkSave({ save: s, fileName: "a" }), graveyardBox: 4 }), [4]);
  assert.deepEqual(graveyardBoxesOf({ ...linkSave({ save: s, fileName: "a" }), graveyardBox: null }), []);
});

test("suggests where new Pokémon were caught from the save's met location", () => {
  const area = (id: string, name: string, species: string[] = []) => ({
    id, name, encounters: species.map((sp) => ({ species: sp, method: "gift" })),
  }) as unknown as Area;
  const areas = [area("starter", "Starter", ["Treecko", "Torchic", "Mudkip"]), area("route-101", "Route 101"), area("team-magma-hideout", "Team Magma Hideout")];
  const s = save([
    mon(256, 1, { metLocation: 16 }), // Combusken: the starter, received on Route 101
    mon(263, 2, { metLocation: 16 }), // Zigzagoon on Route 101
    mon(261, 3, { metLocation: 198 }), // Poochyena in the Magma Hideout
    mon(111, 4, { metLocation: 57 }), // Rhyhorn in the Safari Zone: no such area in the data
    mon(255, 5, { metLocation: 254, otId: 999 }), // a traded Torchic isn't the starter
  ]);
  const plan = planSync(run([]), s, []);
  const where = suggestCaughtAt(plan.items, s, areas, run([]));
  assert.deepEqual(plan.items.map((i) => where[i.key]), [
    { location: "Starter", areaId: "starter" },
    { location: "Route 101", areaId: "route-101" },
    { location: "Team Magma Hideout", areaId: "team-magma-hideout" },
    { location: "Safari Zone" },
    { location: "In-game trade" },
  ]);
  // Once the run has a starter, a Torchic line Pokémon is just where it was met
  const withStarter = run([caught("s", "Mudkip", { areaId: "starter" })]);
  const again = suggestCaughtAt(planSync(withStarter, s, []).items, s, areas, withStarter);
  assert.equal(Object.values(again)[0].areaId, "route-101");
});

test("a part of a place (Gen 6 and 7) goes to the place's area", () => {
  const areas = [{ id: "route-1", name: "Route 1", encounters: [] }, { id: "victory-road", name: "Victory Road", encounters: [] }] as unknown as Area[];
  const xy = { ...save([mon(661, 1, { metLocation: 9 }), mon(611, 2, { metLocation: 104 })]), generation: 6 as const, version: "x-y" };
  const plan = planSync(run([]), xy, []);
  const where = suggestCaughtAt(plan.items, xy, areas, run([]));
  assert.deepEqual(plan.items.map((i) => where[i.key]), [
    { location: "Route 1", areaId: "route-1" },
    { location: "Victory Road", areaId: "victory-road" },
  ]);
});

test("warns about another game or another trainer", () => {
  const s = save([]);
  assert.equal(gameMismatch(s, "emerald", 3), null);
  assert.match(gameMismatch(s, "ruby", 3)!, /Emerald/);
  assert.match(gameMismatch(s, "platinum", 4)!, /Generation 3/);
  assert.equal(gameMismatch({ ...s, generation: 1, version: undefined }, "yellow", 1), null);
  assert.equal(gameMismatch({ ...s, version: "black2-white2", generation: 5 }, "white2", 5), null);
  // Saves that give away their ROM hack by how they number Pokémon
  const inclement = { id: "inclement-emerald", name: "Inclement Emerald" };
  assert.match(gameMismatch({ ...s, detectedHack: "inclement-emerald" }, "emerald", 3)!, /Inclement Emerald save/);
  assert.equal(gameMismatch({ ...s, detectedHack: "inclement-emerald" }, "emerald", 3, inclement), null);
  assert.match(gameMismatch({ ...s, detectedHack: null }, "emerald", 3, inclement)!, /original Emerald/);
  // Hacks that keep the original numbering can't be told from Emerald
  assert.equal(gameMismatch({ ...s, detectedHack: null }, "emerald", 3, { id: "emerald-seaglass", name: "Seaglass" }), null);
  assert.equal(gameMismatch({ ...s, detectedHack: undefined }, "emerald", 3, inclement), null);
  assert.equal(trainerMismatch(s, linkSave({ save: s, fileName: "a.sav" })), null);
  assert.match(trainerMismatch({ ...s, trainer: { name: "Brendan", id: 5 } }, linkSave({ save: s, fileName: "a.sav" }))!, /different playthrough/);
});

test("synced Pokémon follow the save's party slots, levels and moves; the dead stay dead", () => {
  const r = run([
    caught("a", "Torchic", { status: "team", slot: 0 }),
    caught("b", "Wurmple"),
    caught("c", "Zigzagoon", { status: "dead" }),
  ]);
  const s = save(
    [mon(266, 2, { level: 9, moves: [33, 81] }), mon(256, 1, { level: 16, moves: [52] })],
    [[mon(263, 3, { place: { kind: "box", box: 1 } })]],
  );
  const plan = planSync(r, s, []);
  const synced = applySync(r, plan, new Set(), {}, linkSave({ save: s, fileName: "e.sav" }));
  const by = (id: string) => synced.encounters.find((e) => e.id === id)!;
  assert.deepEqual([by("b").status, by("b").slot, by("b").currentLevel, by("b").moves], ["team", 0, 9, ["Tackle", "String Shot"]]);
  assert.deepEqual([by("a").status, by("a").slot, by("a").currentLevel, by("a").moves], ["team", 1, 16, ["Ember"]]);
  assert.equal(by("c").status, "dead");
});

test("badges in the save mark their gyms and the battles before the latest one as won", () => {
  const m = (id: string, kind: Milestone["kind"]): Milestone => ({ id, name: id, kind, team: [] }) as unknown as Milestone;
  const milestones = [
    m("grunt", "evil-team"), m("rival", "rival"), m("gym1", "gym-leader"), m("gym2", "gym-leader"),
    m("boss", "mini-boss"), m("gym3", "gym-leader"), m("after", "rival"), m("gym4", "gym-leader"),
  ];
  const s = { ...save([]), badges: [true, true, true, false] };
  // The rival is already ticked; nothing after the third gym is guessed
  assert.deepEqual(battlesWon(s, milestones, ["rival"]).map((b) => b.id), ["grunt", "gym1", "gym2", "boss", "gym3"]);
  assert.deepEqual(battlesWon({ badges: [false, false, false, false] }, milestones, []), []);
  // Badge flags that don't line up with the gyms: the first gyms, one per badge
  assert.deepEqual(battlesWon({ badges: [true, false] }, milestones, []).map((b) => b.id), ["grunt", "rival", "gym1"]);

  const r = { ...run([]), defeated: ["rival"], badges: 0 };
  const plan = planSync(r, s, []);
  const synced = applySync(r, plan, new Set(), {}, linkSave({ save: s, fileName: "e.sav" }), new Date(), { won: ["grunt", "gym1", "gym2"], milestones });
  assert.deepEqual(synced.defeated, ["rival", "grunt", "gym1", "gym2"]);
  assert.equal(synced.badges, 2);
  assert.equal(synced.syncHistory?.[0].summary, "3 battles won");
  const undone = undoLastSync(synced);
  assert.deepEqual([undone.defeated, undone.badges], [["rival"], 0]);
});

test("Inclement Emerald's own places link Pokémon to their areas", () => {
  const areas: Area[] = [{ id: "verdanturf-glade", name: "Verdanturf Glade", encounters: [] }, { id: "seaspray-cave", name: "Seaspray Cave", encounters: [] }];
  const s = save([mon(25, 1, { metLocation: 219 }), mon(26, 2, { metLocation: 213 })]);
  const plan = planSync(run([]), s, []);
  const where = suggestCaughtAt(plan.items, s, areas, run([]));
  assert.deepEqual(Object.values(where).map((w) => w.areaId), ["verdanturf-glade", "seaspray-cave"]);
});

test("a hack's replaced moves get the hack's names", () => {
  const pokemon = mon(74, 1, { moves: [205, 33] });
  assert.deepEqual(moveNamesOf(pokemon), ["Rollout", "Tackle"]);
  assert.deepEqual(moveNamesOf(pokemon, "platinum-kaizo"), ["Accelerock", "Tackle"]);
});

test("randomized evolutions: a first sync finds evolved Pokémon by nickname, then by place", () => {
  // Emerald's met locations: 16 is Route 101, 17 Route 102
  const r = run([caught("a", "Torchic", { nickname: "Blaze" }), caught("b", "Wurmple", { location: "Route 102" }), caught("c", "Zigzagoon")]);
  const s = save([
    mon(150, 1, { isNicknamed: true, nickname: "Blaze", metLocation: 19 }), mon(4, 2, { metLocation: 17 }),
    mon(7, 3, { metLocation: 16 }), mon(263, 4, { metLocation: 16 }),
  ]);
  const plan = planSync({ ...r, randomized: ["evolutions"] }, s, []);
  // Zigzagoon is still in the save, so the other Pokémon from Route 101 doesn't take its place
  assert.deepEqual([...plan.links], [["a", 1], ["b", 2], ["c", 4]]);
  assert.deepEqual(plan.items.filter((i) => i.kind === "new").map((i) => i.species), ["Squirtle"]);
  // Without randomized evolutions none of that is guessed
  assert.deepEqual([...planSync(r, s, []).links], [["c", 4]]);
});

test("randomized starters: the starter is the one met at its level where nothing wild has it", () => {
  const areas: Area[] = [
    { id: "starter", name: "Starter", encounters: [{ species: "Treecko", method: "gift", minLevel: 5, maxLevel: 5 }] },
    { id: "route-101", name: "Route 101", encounters: [{ species: "Wurmple", method: "walk", minLevel: 2, maxLevel: 3 }] },
    { id: "route-102", name: "Route 102", encounters: [{ species: "Ralts", method: "walk", minLevel: 3, maxLevel: 5 }] },
  ];
  const r: Run = { ...run([]), randomized: ["starters", "wild"] };
  const s = save([mon(4, 1, { metLocation: 16, metLevel: 5 }), mon(252, 2, { metLocation: 17, metLevel: 5 }), mon(7, 3, { metLocation: 16, metLevel: 2 })]);
  const items = planSync(r, s, []).items;
  const where = suggestCaughtAt(items, s, areas, r);
  assert.deepEqual(items.map((i) => where[i.key]?.areaId), ["starter", "route-102", "route-101"]);
  // Two that fit: left to the player
  const two = save([mon(4, 1, { metLocation: 16, metLevel: 5 }), mon(7, 2, { metLocation: 16, metLevel: 5 })]);
  const twoItems = planSync(r, two, []).items;
  assert.deepEqual(twoItems.map((i) => suggestCaughtAt(twoItems, two, areas, r)[i.key]?.areaId), ["route-101", "route-101"]);
});
