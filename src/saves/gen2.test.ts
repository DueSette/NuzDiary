// Run with `npm test`. The saves are built here byte by byte: no real save files in the repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeGbText } from "./gameboy.ts";
import { gen2Checksum, GEN2_LAYOUTS, GEN2_SAVE_SIZE, GEN2_SHARED as S } from "./gen2.ts";
import { parseSave, SaveError } from "./index.ts";

interface Mon {
  dex: number; level: number; nickname: string; ot?: string; otId?: number; dvs?: number; moves?: number[];
  egg?: boolean; met?: { level: number; location: number };
}
type Version = "crystal" | "gold-silver";
const layoutOf = (v: Version) => GEN2_LAYOUTS.find((l) => l.version === v)!;

function writeText(save: Uint8Array, at: number, text: string) {
  save.fill(0x50, at, at + 11);
  save.set(encodeGbText(text), at);
}

function writeList(save: Uint8Array, at: number, capacity: number, monSize: number, mons: Mon[]) {
  save[at] = mons.length;
  mons.forEach((m, i) => (save[at + 1 + i] = m.egg ? 0xfd : m.dex));
  save[at + 1 + mons.length] = 0xff;
  const monsAt = at + 2 + capacity;
  const otAt = monsAt + capacity * monSize;
  const nickAt = otAt + capacity * 11;
  mons.forEach((m, i) => {
    const p = monsAt + i * monSize;
    save[p] = m.dex;
    (m.moves ?? [33]).forEach((move, j) => (save[p + 0x02 + j] = move));
    const otId = m.otId ?? 54321;
    save[p + 0x06] = otId >> 8;
    save[p + 0x07] = otId & 0xff;
    const dvs = m.dvs ?? 0xfeed;
    save[p + 0x15] = dvs >> 8;
    save[p + 0x16] = dvs & 0xff;
    if (m.met) {
      save[p + 0x1d] = (2 << 6) | m.met.level; // daytime
      save[p + 0x1e] = 0x80 | m.met.location; // caught by a girl
    }
    save[p + 0x1f] = m.level;
    writeText(save, otAt + i * 11, m.ot ?? "KRIS");
    writeText(save, nickAt + i * 11, m.nickname);
  });
}

function buildSave(version: Version, opts: { party: Mon[]; openBox?: number; boxes?: Record<number, Mon[]>; girl?: boolean }) {
  const L = layoutOf(version);
  const save = new Uint8Array(GEN2_SAVE_SIZE);
  save[S.magic] = 0x63;
  save[L.magic] = 0x7f;
  save[S.playerId] = 54321 >> 8;
  save[S.playerId + 1] = 54321 & 0xff;
  writeText(save, S.playerName, "KRIS");
  save[L.johtoBadges] = 0b00000011; // Zephyr, Hive
  save[L.johtoBadges + 1] = 0b00000001; // Boulder
  save[L.dexCaught] = 0b10000000; // #8
  save[L.dexSeen + 31] = 0b00000100; // #251: bit 250 is bit 2 of byte 31
  save[L.currentBox] = opts.openBox ?? 0;
  if (L.gender) save[L.gender] = opts.girl ? 1 : 0;
  writeList(save, L.party, S.partyCapacity, S.partyMonSize, opts.party);
  const openBox = opts.openBox ?? 0;
  for (let b = 0; b < 14; b++) {
    const at = b === openBox ? L.currentBoxData : S.boxBanks[Math.floor(b / 7)] + (b % 7) * S.boxStride;
    writeList(save, at, S.boxCapacity, S.boxMonSize, opts.boxes?.[b + 1] ?? []);
  }
  const sum = gen2Checksum(save, S.checksumFrom, L.checksumTo);
  save[L.checksum] = sum & 0xff;
  save[L.checksum + 1] = sum >> 8;
  return save;
}

test("tells Crystal from Gold/Silver and reads the trainer, badges and Pokédex", () => {
  const crystal = parseSave(buildSave("crystal", { party: [{ dex: 155, level: 5, nickname: "CYNDAQUIL" }], girl: true }));
  assert.equal(crystal.generation, 2);
  assert.equal(crystal.version, "crystal");
  assert.deepEqual(crystal.trainer, { name: "KRIS", id: 54321, gender: "female" });
  assert.deepEqual(crystal.badges.map((b, i) => (b ? i : -1)).filter((i) => i >= 0), [0, 1, 8]);
  assert.deepEqual(crystal.dexCaught, [8]);
  assert.deepEqual(crystal.dexSeen, [251]);

  const gold = parseSave(buildSave("gold-silver", { party: [{ dex: 158, level: 5, nickname: "TOTODILE" }] }));
  assert.equal(gold.version, "gold-silver");
  assert.equal(gold.trainer.gender, "male");
  assert.equal(gold.party[0].speciesId, 158);
});

test("reads party Pokémon, with Crystal's met level and location", () => {
  const data = parseSave(buildSave("crystal", {
    party: [
      { dex: 155, level: 14, nickname: "EMBER", moves: [33, 43, 52], met: { level: 5, location: 1 } },
      { dex: 16, level: 4, nickname: "PIDGEY", ot: "SILVER", otId: 7, dvs: 0x0102 },
    ],
  }));
  const [ember, pidgey] = data.party;
  assert.deepEqual(
    [ember.speciesId, ember.level, ember.nickname, ember.isNicknamed, ember.metLevel, ember.metLocation],
    [155, 14, "EMBER", true, 5, 1],
  );
  assert.deepEqual(ember.moves, [33, 43, 52]);
  assert.equal(pidgey.isNicknamed, false);
  assert.equal(pidgey.metLocation, undefined, "no caught data: no met location");
  assert.equal(pidgey.otName, "SILVER");
  assert.equal(pidgey.pid, ((7 << 16) | 0x0102) >>> 0);
});

test("leaves Eggs out", () => {
  const data = parseSave(buildSave("crystal", {
    party: [{ dex: 152, level: 5, nickname: "CHIKORITA" }, { dex: 175, level: 5, nickname: "EGG", egg: true }],
  }));
  assert.deepEqual(data.party.map((m) => m.speciesId), [152]);
});

test("reads all 14 boxes, the open one from bank 1", () => {
  for (const version of ["crystal", "gold-silver"] as const) {
    const data = parseSave(buildSave(version, {
      party: [],
      openBox: 4,
      boxes: {
        1: [{ dex: 19, level: 3, nickname: "RATTATA" }],
        5: [{ dex: 129, level: 10, nickname: "SPLASH" }],
        14: [{ dex: 92, level: 20, nickname: "GASTLY" }],
      },
    }));
    assert.equal(data.boxes.length, 14);
    assert.deepEqual(data.boxes.map((b) => b.map((m) => m.speciesId)).flatMap((ids, i) => (ids.length ? [[i + 1, ...ids]] : [])),
      [[1, 19], [5, 129], [14, 92]], version);
    assert.deepEqual(data.boxes[4][0].place, { kind: "box", box: 5 });
  }
});

test("a Gen 2 save isn't mistaken for Gen 1, and damaged ones are refused", () => {
  const save = buildSave("gold-silver", { party: [] });
  assert.equal(parseSave(save).generation, 2);
  save[0x2a00] ^= 0xff;
  assert.throws(() => parseSave(save), SaveError);
});
