// Run with `npm test`. The saves are built here byte by byte: no real save files in the repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { experienceAtLevel } from "./experience.ts";
import { crc16, gen4Crypt } from "./gen4.ts";
import { encodeGen5Text, GEN5_LAYOUTS, GEN5_SAVE_SIZE, GEN5_SHARED as S, type Gen5Layout } from "./gen5.ts";
import { parseSave, SaveError } from "./index.ts";

const ORDERS = [
  "ABCD", "ABDC", "ACBD", "ACDB", "ADBC", "ADCB", "BACD", "BADC", "BCAD", "BCDA", "BDAC", "BDCA",
  "CABD", "CADB", "CBAD", "CBDA", "CDAB", "CDBA", "DABC", "DACB", "DBAC", "DBCA", "DCAB", "DCBA",
];
const put16 = (b: Uint8Array, at: number, v: number) => { b[at] = v & 0xff; b[at + 1] = (v >>> 8) & 0xff; };
const put32 = (b: Uint8Array, at: number, v: number) => { put16(b, at, v & 0xffff); put16(b, at + 2, v >>> 16); };
const putText = (b: Uint8Array, at: number, text: string) => encodeGen5Text(text).forEach((c, i) => put16(b, at + i * 2, c));

type Version = Gen5Layout["version"];
const layoutOf = (v: Version) => GEN5_LAYOUTS.find((l) => l.version === v)!;

interface Mon {
  dex: number; pid: number; level: number; nickname?: string; ot?: string; nature?: number; moves?: number[];
  met?: number; metLevel?: number; form?: number; egg?: boolean;
}

function encodeMon(m: Mon, size: number): Uint8Array {
  const plain = new Uint8Array(128);
  const at = (offset: number) => offset - 0x08;
  put16(plain, at(0x08), m.dex);
  put16(plain, at(0x0c), 24680);
  put32(plain, at(0x10), experienceAtLevel(m.dex, m.level));
  (m.moves ?? [33]).forEach((move, i) => put16(plain, at(0x28) + i * 2, move));
  put32(plain, at(0x38), (m.egg ? 1 << 30 : 0) + (m.nickname ? 0x80000000 : 0));
  plain[at(0x40)] = (m.form ?? 0) << 3;
  plain[at(0x41)] = m.nature ?? 0;
  put32(plain, at(0x44), 0xdeadbeef); // Gen 5 uses these bytes for other things: not a met location
  putText(plain, at(0x48), m.nickname ?? "Species");
  putText(plain, at(0x68), m.ot ?? "Hilda");
  put16(plain, at(0x80), m.met ?? 4);
  plain[at(0x84)] = m.metLevel ?? m.level;

  const shuffled = new Uint8Array(128);
  [...ORDERS[((m.pid & 0x3e000) >>> 13) % 24]].forEach((letter, i) => {
    const block = "ABCD".indexOf(letter);
    shuffled.set(plain.subarray(block * 32, block * 32 + 32), i * 32);
  });
  let checksum = 0;
  for (let i = 0; i < 128; i += 2) checksum = (checksum + (plain[i] | (plain[i + 1] << 8))) & 0xffff;
  const out = new Uint8Array(size);
  put32(out, 0, m.pid);
  put16(out, 6, checksum);
  out.set(gen4Crypt(shuffled, 0, 128, checksum), 0x08);
  if (size > 136) {
    const stats = new Uint8Array(84);
    stats[0x8c - 136] = m.level;
    out.set(gen4Crypt(stats, 0, 84, m.pid), 136);
  }
  return out;
}

interface Spec { party?: Mon[]; boxes?: Record<number, Mon[]>; badges?: number; female?: boolean; name?: string }

function writeCopy(save: Uint8Array, base: number, L: Gen5Layout, spec: Spec) {
  const trainer = base + L.trainer.at;
  putText(save, trainer + S.name, spec.name ?? "Hilda");
  put16(save, trainer + S.trainerId, 24680);
  save[trainer + S.gender] = spec.female ? 1 : 0;
  put16(save, trainer + S.playHours, 42);
  save[trainer + S.playHours + 2] = 7;
  save[trainer + S.playHours + 3] = 30;
  const party = spec.party ?? [];
  save[base + S.party.at + S.partyCount] = party.length;
  party.forEach((m, i) => save.set(encodeMon(m, S.partyMonSize), base + S.party.at + S.partyMons + i * S.partyMonSize));
  for (const [box, mons] of Object.entries(spec.boxes ?? {})) {
    mons.forEach((m, i) => save.set(encodeMon(m, 136), base + S.box(Number(box) - 1).at + i * 136));
  }
  save[base + L.misc.at + S.badges] = spec.badges ?? 0;
  const dex = base + L.dex.at;
  save[dex + S.dexCaught] = 0b1; // caught #1
  save[dex + S.dexSeen + 3 * S.dexBytes + 81] = 0b1; // seen #649 (bit 648: byte 81), as a shiny female
  // Every block's checksum into the table, then the table's own
  const table = base + L.checksumTable.at;
  for (const block of [...Array.from({ length: 24 }, (_, n) => S.box(n)), S.party, L.trainer, L.misc, L.dex]) {
    put16(save, table + block.index * 2, crc16(save, base + block.at, block.size));
  }
  put16(save, table + L.checksumTable.size + 0x0e, crc16(save, table, L.checksumTable.size));
}

function buildSave(version: Version, spec: Spec, backup?: Spec) {
  const L = layoutOf(version);
  const save = new Uint8Array(GEN5_SAVE_SIZE);
  writeCopy(save, 0, L, spec);
  if (backup) writeCopy(save, L.backup, L, backup);
  return save;
}

test("tells Black/White from Black 2/White 2 and reads the trainer, badges, Pokédex and play time", () => {
  for (const version of ["black-white", "black2-white2"] as const) {
    const data = parseSave(buildSave(version, {
      female: true, badges: 0b11000001, name: "Rosa♀", party: [{ dex: 495, pid: 1, level: 5 }],
    }));
    assert.equal(data.generation, 5);
    assert.equal(data.version, version);
    assert.deepEqual(data.trainer, { name: "Rosa♀", id: 24680, gender: "female" });
    assert.deepEqual(data.badges.map((b, i) => (b ? i : -1)).filter((i) => i >= 0), [0, 6, 7]);
    assert.deepEqual(data.dexCaught, [1]);
    assert.deepEqual(data.dexSeen, [649]);
    assert.deepEqual(data.playTime, { hours: 42, minutes: 7, seconds: 30 });
  }
});

test("reads party Pokémon in all 24 block orders, with the stored nature and UTF-16 names", () => {
  for (let shift = 0; shift < 24; shift++) {
    const pid = (shift << 13) | 0x77;
    const [mon] = parseSave(buildSave("black2-white2", {
      party: [{ dex: 501, pid, level: 31, nickname: "Shellé", ot: "Nate", nature: 15, moves: [55, 362], met: 33, metLevel: 5 }],
    })).party;
    assert.deepEqual(
      [mon.speciesId, mon.level, mon.nickname, mon.isNicknamed, mon.otName, mon.nature, mon.moves, mon.metLocation, mon.metLevel],
      [501, 31, "Shellé", true, "Nate", "Modest", [55, 362], 33, 5],
      `shift ${shift}`,
    );
  }
});

test("reads all 24 boxes with levels from experience, without Eggs", () => {
  const data = parseSave(buildSave("black-white", {
    boxes: {
      1: [{ dex: 506, pid: 3, level: 4 }, { dex: 636, pid: 4, level: 1, egg: true }],
      24: [{ dex: 643, pid: 5, level: 50, form: 0 }],
    },
  }));
  assert.equal(data.boxes.length, 24);
  assert.deepEqual(data.boxes[0].map((m) => [m.speciesId, m.level, m.isNicknamed]), [[506, 4, false]]);
  assert.deepEqual(data.boxes[23].map((m) => [m.speciesId, m.level]), [[643, 50]]);
  assert.deepEqual(data.boxes[23][0].place, { kind: "box", box: 24 });
});

test("falls back to the backup copy, and a damaged box only empties that box", () => {
  const save = buildSave("black2-white2",
    { party: [{ dex: 498, pid: 1, level: 9 }], boxes: { 2: [{ dex: 504, pid: 2, level: 3 }] } },
    { party: [{ dex: 497, pid: 1, level: 8 }] });
  assert.equal(parseSave(save).party[0].speciesId, 498);
  // A damaged box in the main copy: just that box is empty.
  save[S.box(1).at + 5] ^= 0xff;
  let data = parseSave(save);
  assert.equal(data.party[0].speciesId, 498);
  assert.equal(data.boxes[1].length, 0);
  // A damaged party in the main copy: the backup is read.
  save[S.party.at + 0x40] ^= 0xff;
  data = parseSave(save);
  assert.equal(data.party[0].speciesId, 497);
});

test("damaged and unknown files are refused", () => {
  const save = buildSave("black-white", { party: [] });
  save[0x19400 + 2] ^= 0xff;
  assert.throws(() => parseSave(save), SaveError);
  assert.throws(() => parseSave(new Uint8Array(GEN5_SAVE_SIZE).fill(0xff)), SaveError);
});
