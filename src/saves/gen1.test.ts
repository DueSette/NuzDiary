// Run with `npm test`. The saves are built here byte by byte: no real save files in the repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeGbText, gen1Checksum, GEN1, GEN1_SAVE_SIZE } from "./gen1.ts";
import { GEN1_SPECIES } from "./gen1Species.ts";
import { parseSave, SaveError } from "./index.ts";

const indexOf = (dexId: number) => GEN1_SPECIES.indexOf(dexId);

interface Mon { dex: number; level: number; nickname: string; ot?: string; otId?: number; dvs?: number; moves?: number[] }

function writeText(save: Uint8Array, at: number, text: string) {
  save.fill(0x50, at, at + GEN1.nameSize);
  save.set(encodeGbText(text), at);
}

function writeList(save: Uint8Array, at: number, capacity: number, monSize: number, mons: Mon[]) {
  save[at] = mons.length;
  mons.forEach((m, i) => (save[at + 1 + i] = indexOf(m.dex)));
  save[at + 1 + mons.length] = 0xff;
  const monsAt = at + 2 + capacity;
  const otAt = monsAt + capacity * monSize;
  const nickAt = otAt + capacity * GEN1.nameSize;
  mons.forEach((m, i) => {
    const p = monsAt + i * monSize;
    save[p] = indexOf(m.dex);
    save[p + 0x03] = m.level;
    (m.moves ?? [33]).forEach((move, j) => (save[p + 0x08 + j] = move));
    const otId = m.otId ?? 12345;
    save[p + 0x0c] = otId >> 8;
    save[p + 0x0d] = otId & 0xff;
    const dvs = m.dvs ?? 0xabcd;
    save[p + 0x1b] = dvs >> 8;
    save[p + 0x1c] = dvs & 0xff;
    if (monSize === GEN1.partyMonSize) {
      save[p + 0x03] = 2; // stale box level: the parser must use 0x21
      save[p + 0x21] = m.level;
    }
    writeText(save, otAt + i * GEN1.nameSize, m.ot ?? "ASH");
    writeText(save, nickAt + i * GEN1.nameSize, m.nickname);
  });
}

function buildSave(opts: { party: Mon[]; openBox?: number; boxesSetUp?: boolean; boxes?: Record<number, Mon[]> }) {
  const save = new Uint8Array(GEN1_SAVE_SIZE);
  writeText(save, GEN1.playerName, "ASH");
  save[GEN1.playerId] = 12345 >> 8;
  save[GEN1.playerId + 1] = 12345 & 0xff;
  save[GEN1.badges] = 0b00000111; // Boulder, Cascade, Thunder
  save[GEN1.dexCaught] = 0b00000001; // #1
  save[GEN1.dexSeen] = 0b00001001; // #1, #4
  save[GEN1.dexSeen + 18] = 0b01000000; // #151 is bit 6 of byte 18
  save[GEN1.playHours] = 12;
  save[GEN1.playMinutes] = 34;
  save[GEN1.playSeconds] = 56;
  writeList(save, GEN1.party, GEN1.partyCapacity, GEN1.partyMonSize, opts.party);
  const openBox = opts.openBox ?? 0;
  save[GEN1.currentBox] = openBox | (opts.boxesSetUp ? 0x80 : 0);
  // Banks 2–3 of a fresh cartridge: blank
  save.fill(0xff, 0x4000, 0x8000);
  for (const [box, mons] of Object.entries(opts.boxes ?? {})) {
    const b = Number(box) - 1;
    const at = b === openBox ? GEN1.currentBoxData : GEN1.boxBanks[Math.floor(b / 6)] + (b % 6) * GEN1.boxSize;
    writeList(save, at, GEN1.boxCapacity, GEN1.boxMonSize, mons);
  }
  if (!opts.boxes?.[openBox + 1]) writeList(save, GEN1.currentBoxData, GEN1.boxCapacity, GEN1.boxMonSize, []);
  save[GEN1.checksum] = gen1Checksum(save, GEN1.playerName, GEN1.checksum);
  return save;
}

test("the species table covers all 151 and starts with Rhydon", () => {
  assert.equal(GEN1_SPECIES[1], 112);
  assert.equal(new Set(GEN1_SPECIES.filter(Boolean)).size, 151);
});

test("reads the trainer, badges, Pokédex and play time", () => {
  const data = parseSave(buildSave({ party: [{ dex: 25, level: 5, nickname: "PIKACHU" }] }));
  assert.equal(data.generation, 1);
  assert.deepEqual(data.trainer, { name: "ASH", id: 12345 });
  assert.deepEqual(data.badges, [true, true, true, false, false, false, false, false]);
  assert.deepEqual(data.dexCaught, [1]);
  assert.deepEqual(data.dexSeen, [1, 4, 151]);
  assert.deepEqual(data.playTime, { hours: 12, minutes: 34, seconds: 56 });
});

test("reads the party with real levels, nicknames, moves and a lasting id", () => {
  const data = parseSave(buildSave({
    party: [
      { dex: 6, level: 36, nickname: "BLAZE", moves: [52, 163] },
      { dex: 122, level: 20, nickname: "MR.MIME" },
      { dex: 29, level: 9, nickname: "NIDORAN♀", ot: "GARY", otId: 999, dvs: 0x1234 },
    ],
  }));
  const [blaze, mime, nido] = data.party;
  assert.equal(blaze.speciesId, 6);
  assert.equal(blaze.level, 36);
  assert.equal(blaze.nickname, "BLAZE");
  assert.equal(blaze.isNicknamed, true);
  assert.deepEqual(blaze.moves, [52, 163]);
  assert.deepEqual(blaze.place, { kind: "party" });
  assert.equal(mime.isNicknamed, false);
  assert.equal(nido.isNicknamed, false);
  assert.equal(nido.otName, "GARY");
  assert.equal(nido.pid, ((999 << 16) | 0x1234) >>> 0);
  assert.notEqual(blaze.pid, nido.pid);
});

test("the id survives evolution", () => {
  const before = parseSave(buildSave({ party: [{ dex: 4, level: 15, nickname: "BLAZE" }] })).party[0];
  const after = parseSave(buildSave({ party: [{ dex: 5, level: 16, nickname: "BLAZE" }] })).party[0];
  assert.equal(before.pid, after.pid);
});

test("before the player first switches boxes, only the open box is read", () => {
  const data = parseSave(buildSave({ party: [], boxes: { 1: [{ dex: 16, level: 3, nickname: "PIDGEY" }] } }));
  assert.equal(data.boxes.length, 12);
  assert.deepEqual(data.boxes[0].map((m) => m.speciesId), [16]);
  assert.deepEqual(data.boxes[0][0].place, { kind: "box", box: 1 });
  assert.ok(data.boxes.slice(1).every((b) => b.length === 0));
});

test("reads the open box from bank 1 and the others from banks 2 and 3", () => {
  const data = parseSave(buildSave({
    party: [],
    openBox: 2,
    boxesSetUp: true,
    boxes: {
      1: [{ dex: 19, level: 4, nickname: "RATTATA" }],
      3: [{ dex: 129, level: 5, nickname: "SPLASHY" }],
      12: [{ dex: 92, level: 18, nickname: "GASTLY" }, { dex: 74, level: 12, nickname: "ROCKY" }],
    },
  }));
  assert.deepEqual(data.boxes[0].map((m) => m.speciesId), [19]);
  assert.deepEqual(data.boxes[2].map((m) => m.nickname), ["SPLASHY"]);
  assert.deepEqual(data.boxes[11].map((m) => [m.speciesId, m.level]), [[92, 18], [74, 12]]);
  assert.ok(data.boxes[1].length === 0);
});

test("an emulator's extra bytes after the 32 KB are ignored", () => {
  const save = buildSave({ party: [{ dex: 1, level: 5, nickname: "BULBASAUR" }] });
  const withFooter = new Uint8Array(GEN1_SAVE_SIZE + 0x30);
  withFooter.set(save);
  assert.equal(parseSave(withFooter).party[0].speciesId, 1);
});

test("damaged, blank and unknown files are refused with a message", () => {
  const save = buildSave({ party: [] });
  save[GEN1.party + 50] ^= 0xff;
  assert.throws(() => parseSave(save), SaveError);
  assert.throws(() => parseSave(new Uint8Array(GEN1_SAVE_SIZE)), SaveError);
  assert.throws(() => parseSave(new Uint8Array(1234)), SaveError);
});
