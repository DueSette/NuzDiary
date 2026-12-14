// Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { SaveData, SavePokemon } from "./saves/types.ts";
import type { Encounter, Run } from "./types.ts";
import { INCLEMENT_CALC_URL, inclementCalcLink } from "./inclementCalc.ts";

const stats = (n: number) => ({ hp: n, atk: n, def: n, spa: n, spd: n, spe: n });
const mon = (pid: number, extra: Partial<SavePokemon> = {}): SavePokemon => ({
  speciesId: 130, rawSpecies: 130, pid, nickname: "GYARADOS", isNicknamed: false, level: 30, otName: "May", otId: 1,
  moves: [44, 82], place: { kind: "party" }, nature: "Adamant", abilityNum: 1, heldItem: 0, ivs: stats(31), evs: stats(0), ...extra,
});
const caught = (id: string, extra: Partial<Encounter>): Encounter => ({ id, location: "Route 102", species: "Gyarados", outcome: "caught", ...extra });

test("the calc link carries the matched Pokémon's builds and their party / box / dead state", () => {
  const save: SaveData = {
    generation: 3, version: "emerald", trainer: { name: "May", id: 1 }, badges: [], dexSeen: [], dexCaught: [],
    party: [mon(4), mon(1, { isNicknamed: true, nickname: "Splash", heldItem: 273 })],
    boxes: [[mon(2, { rawSpecies: 1042, speciesId: 479, place: { kind: "box", box: 1 } })], [mon(3)]],
  };
  const run: Run = {
    id: "r", name: "Ünicode run", gameId: "emerald", hackId: "inclement-emerald", startedOn: "2026-12-01", status: "active", rules: "",
    encounters: [
      caught("a", { pid: 1, status: "team" }),
      caught("f", { pid: 4, status: "team" }), // first in the in-game party, logged later
      caught("b", { pid: 2, status: "box" }),
      caught("c", { pid: 3, status: "dead" }),
      caught("d", { status: "box" }), // never synced: no build to send
      { id: "e", location: "Route 103", species: "Zigzagoon", outcome: "fainted" },
    ],
  };
  const link = inclementCalcLink(run, save);
  assert.equal(link.sent, 4);
  assert.equal(link.unmatched, 1);
  assert.ok(link.url.startsWith(`${INCLEMENT_CALC_URL}#nuzdiary=`));
  const encoded = link.url.split("#nuzdiary=")[1];
  assert.match(encoded, /^[A-Za-z0-9_-]+$/); // base64url, no padding
  const data = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  assert.equal(data.run, "Ünicode run");
  assert.deepEqual(data.mons.map((m: { pid: number; species: number; state: string; nickname?: string }) => [m.pid, m.species, m.state, m.nickname]), [
    [4, 130, "party", undefined], [1, 130, "party", "Splash"], [2, 1042, "box", undefined], [3, 130, "dead", undefined],
  ]);
  assert.deepEqual(data.mons[1], {
    pid: 1, species: 130, nickname: "Splash", level: 30, nature: "Adamant", abilityNum: 1, item: 273,
    moves: [44, 82], ivs: stats(31), evs: stats(0), state: "party",
  });
});

test("a trainer button's link selects the trainer, with the player's level and difficulty, even with no save", () => {
  const run: Run = {
    id: "r", name: "Run", gameId: "emerald", hackId: "inclement-emerald", difficulty: "hard", startedOn: "2026-12-01", status: "active", rules: "",
    encounters: [],
  };
  const trainer = { name: "Roxanne", location: "Rustboro City", kind: "gym-leader", species: ["Aron", "Tyrunt", "Nosepass"], double: false };
  const decode = (url: string) => JSON.parse(Buffer.from(url.split("#nuzdiary=")[1], "base64url").toString("utf8"));
  const bare = decode(inclementCalcLink(run, undefined, trainer).url);
  assert.deepEqual(bare.trainer, trainer);
  assert.deepEqual(bare.mons, []);
  assert.equal(bare.difficulty, "hard");
  assert.equal(bare.playerLevel, undefined);
  const save: SaveData = {
    generation: 3, version: "emerald", trainer: { name: "May", id: 1 }, badges: [], dexSeen: [], dexCaught: [],
    party: [mon(1, { level: 14 }), mon(2, { level: 16 })], boxes: [],
  };
  assert.equal(decode(inclementCalcLink(run, save, trainer).url).playerLevel, 16);
});
