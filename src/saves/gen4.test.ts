// Run with `npm test`. The saves are built here byte by byte: no real save files in the repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { experienceAtLevel } from "./experience.ts";
import { crc16, encodeGen4Text, gen4Crypt, GEN4_LAYOUTS, GEN4_PARTITION, GEN4_SAVE_SIZE, type Gen4Layout } from "./gen4.ts";
import { parseSave, SaveError } from "./index.ts";

const ORDERS = [
  "ABCD", "ABDC", "ACBD", "ACDB", "ADBC", "ADCB", "BACD", "BADC", "BCAD", "BCDA", "BDAC", "BDCA",
  "CABD", "CADB", "CBAD", "CBDA", "CDAB", "CDBA", "DABC", "DACB", "DBAC", "DBCA", "DCAB", "DCBA",
];
const put16 = (b: Uint8Array, at: number, v: number) => { b[at] = v & 0xff; b[at + 1] = (v >>> 8) & 0xff; };
const put32 = (b: Uint8Array, at: number, v: number) => { put16(b, at, v & 0xffff); put16(b, at + 2, v >>> 16); };
const putText = (b: Uint8Array, at: number, text: string) => encodeGen4Text(text).forEach((c, i) => put16(b, at + i * 2, c));

type Version = Gen4Layout["version"];
const layoutOf = (v: Version) => GEN4_LAYOUTS.find((l) => l.version === v)!;

interface Mon {
  dex: number; pid: number; nickname?: string; level: number; ot?: string; moves?: number[];
  met?: number; dpMet?: number; metLevel?: number; form?: number; egg?: boolean; corrupt?: boolean;
}

function encodeMon(m: Mon, size: number): Uint8Array {
  // The unshuffled 128 bytes, at Bulbapedia's offsets minus 8
  const plain = new Uint8Array(128);
  const at = (offset: number) => offset - 0x08;
  put16(plain, at(0x08), m.dex);
  put16(plain, at(0x0c), 12345);
  put16(plain, at(0x0e), 54321);
  put32(plain, at(0x10), experienceAtLevel(m.dex, m.level));
  (m.moves ?? [33]).forEach((move, i) => put16(plain, at(0x28) + i * 2, move));
  put32(plain, at(0x38), (m.egg ? 1 << 30 : 0) + (m.nickname ? 0x80000000 : 0));
  plain[at(0x40)] = (m.form ?? 0) << 3;
  if (m.met) put16(plain, at(0x46), m.met);
  putText(plain, at(0x48), m.nickname ?? "SPECIES");
  putText(plain, at(0x68), m.ot ?? "Dawn");
  put16(plain, at(0x80), m.dpMet ?? 0);
  plain[at(0x84)] = (m.metLevel ?? m.level) | 0x80;

  const shuffled = new Uint8Array(128);
  [...ORDERS[((m.pid & 0x3e000) >>> 13) % 24]].forEach((letter, i) => {
    const block = "ABCD".indexOf(letter);
    shuffled.set(plain.subarray(block * 32, block * 32 + 32), i * 32);
  });
  let checksum = 0;
  for (let i = 0; i < 128; i += 2) checksum = (checksum + (plain[i] | (plain[i + 1] << 8))) & 0xffff;

  const out = new Uint8Array(size);
  put32(out, 0, m.pid);
  put16(out, 6, m.corrupt ? checksum ^ 1 : checksum);
  out.set(gen4Crypt(shuffled, 0, 128, checksum), 0x08);
  if (size > 136) {
    const stats = new Uint8Array(100);
    stats[0x8c - 136] = m.level;
    out.set(gen4Crypt(stats, 0, 100, m.pid), 136);
  }
  return out;
}

interface Spec { party?: Mon[]; boxes?: Record<number, Mon[]>; badges?: number; kantoBadges?: number; female?: boolean; name?: string }

function writeFooter(save: Uint8Array, start: number, size: number, layout: Gen4Layout, counter: number) {
  const f = start + size - layout.footer.size;
  put32(save, f + layout.footer.counter, counter);
  put32(save, f + layout.footer.blockSize, size);
  put16(save, f + layout.footer.crc, crc16(save, start, size - layout.footer.size));
}

function writeGeneral(save: Uint8Array, base: number, L: Gen4Layout, spec: Spec, counter: number) {
  putText(save, base + L.name, spec.name ?? "Dawn");
  put16(save, base + L.trainerId, 12345);
  save[base + L.gender] = spec.female ? 1 : 0;
  save[base + L.badges] = spec.badges ?? 0;
  if (L.badges2 !== undefined) save[base + L.badges2] = spec.kantoBadges ?? 0;
  put16(save, base + L.playHours, 321);
  save[base + L.playHours + 2] = 9;
  save[base + L.playHours + 3] = 59;
  const party = spec.party ?? [];
  save[base + L.partyCount] = party.length;
  party.forEach((m, i) => save.set(encodeMon(m, 236), base + L.party + i * 236));
  const dex = base + 0x1300;
  put32(save, dex, 0xbeefcafe);
  save[dex + 4] = 0b1; // caught #1
  save[dex + 0x44 + 61] = 0b10000; // seen #493: bit 492 is byte 61, bit 4
  writeFooter(save, base, L.generalSize, L, counter);
}

function writeStorage(save: Uint8Array, base: number, L: Gen4Layout, spec: Spec, counter: number) {
  const start = base + L.storageStart;
  for (const [box, mons] of Object.entries(spec.boxes ?? {})) {
    mons.forEach((m, i) => save.set(encodeMon(m, 136), start + L.boxes + (Number(box) - 1) * L.boxStride + i * 136));
  }
  writeFooter(save, start, L.storageSize, L, counter);
}

/** `general` and `storage` can each come from a different half of the file, like the game's saves */
function buildSave(version: Version, spec: Spec, older?: { general?: Spec; storage?: Spec; newerHalf?: 0 | 1 }) {
  const L = layoutOf(version);
  const save = new Uint8Array(GEN4_SAVE_SIZE);
  const half = older?.newerHalf ?? 0;
  writeGeneral(save, half * GEN4_PARTITION, L, spec, 10);
  writeStorage(save, half * GEN4_PARTITION, L, spec, 10);
  if (older?.general) writeGeneral(save, (1 - half) * GEN4_PARTITION, L, older.general, 9);
  if (older?.storage) writeStorage(save, (1 - half) * GEN4_PARTITION, L, older.storage, 9);
  return save;
}

test("CRC-16-CCITT matches the standard check value", () => {
  assert.equal(crc16(new TextEncoder().encode("123456789"), 0, 9), 0x29b1);
});

test("tells the three games apart and reads the trainer, badges, Pokédex and play time", () => {
  for (const version of ["diamond-pearl", "platinum", "heartgold-soulsilver"] as const) {
    const data = parseSave(buildSave(version, {
      female: true, badges: 0b101, kantoBadges: 0b10000000, name: "Lucía",
      party: [{ dex: 393, pid: 0xabc, nickname: "Pip", level: 12 }],
    }));
    assert.equal(data.generation, 4);
    assert.equal(data.version, version);
    assert.deepEqual(data.trainer, { name: "Lucía", id: 12345, gender: "female" });
    const earned = data.badges.map((b, i) => (b ? i : -1)).filter((i) => i >= 0);
    assert.deepEqual(earned, version === "heartgold-soulsilver" ? [0, 2, 15] : [0, 2], version);
    assert.deepEqual(data.dexCaught, [1]);
    assert.deepEqual(data.dexSeen, [493]);
    assert.deepEqual(data.playTime, { hours: 321, minutes: 9, seconds: 59 });
    assert.equal(data.party[0].speciesId, 393);
  }
});

test("decrypts Pokémon in all 24 block orders, with party levels from the encrypted stats", () => {
  for (let shift = 0; shift < 24; shift++) {
    const pid = (shift << 13) | 0x1235;
    const [mon] = parseSave(buildSave("platinum", {
      party: [{ dex: 448, pid, nickname: "Aura", level: 47, moves: [396, 406], met: 234, metLevel: 1, form: 0 }],
    })).party;
    assert.deepEqual(
      [mon.speciesId, mon.level, mon.nickname, mon.isNicknamed, mon.moves, mon.metLocation, mon.metLevel, mon.pid],
      [448, 47, "Aura", true, [396, 406], 234, 1, pid],
      `shift ${shift}`,
    );
  }
});

test("reads natures, forms, trainers and Diamond/Pearl's met location", () => {
  const [shellos, starly] = parseSave(buildSave("diamond-pearl", {
    party: [
      { dex: 422, pid: 25 * 1000 + 3, level: 20, form: 1, dpMet: 47, ot: "Barry" },
      { dex: 396, pid: 7, level: 3 },
    ],
  })).party;
  assert.equal(shellos.form, 1);
  assert.equal(shellos.nature, "Adamant");
  assert.equal(shellos.metLocation, 47);
  assert.equal(shellos.otName, "Barry");
  assert.equal(shellos.otId, 12345);
  assert.equal(starly.isNicknamed, false);
});

test("reads all 18 boxes with levels from experience; Eggs, Bad Eggs and empty slots are left out", () => {
  for (const version of ["platinum", "heartgold-soulsilver"] as const) {
    const data = parseSave(buildSave(version, {
      boxes: {
        1: [{ dex: 155, pid: 1, level: 5 }, { dex: 175, pid: 2, level: 1, egg: true }],
        18: [{ dex: 130, pid: 3, level: 33 }, { dex: 129, pid: 4, level: 5, corrupt: true }],
      },
    }));
    assert.equal(data.boxes.length, 18);
    assert.deepEqual(data.boxes[0].map((m) => [m.speciesId, m.level]), [[155, 5]], version);
    assert.deepEqual(data.boxes[17].map((m) => [m.speciesId, m.level]), [[130, 33]], version);
    assert.deepEqual(data.boxes[17][0].place, { kind: "box", box: 18 });
  }
});

test("takes the newest general and storage blocks, even from different halves", () => {
  const save = buildSave(
    "heartgold-soulsilver",
    { party: [{ dex: 156, pid: 9, level: 14 }], boxes: { 1: [{ dex: 16, pid: 8, level: 4 }] } },
    { general: { party: [{ dex: 155, pid: 9, level: 13 }] }, storage: { boxes: { 1: [{ dex: 19, pid: 8, level: 3 }] } }, newerHalf: 1 },
  );
  // Both newer blocks (Quilava, Pidgey) are in the second half.
  let data = parseSave(save);
  assert.equal(data.party[0].speciesId, 156);
  assert.equal(data.boxes[0][0].speciesId, 16);
  // Damage the newer storage block: the PC comes from the first half (Rattata), the party doesn't.
  const L = GEN4_LAYOUTS.find((l) => l.version === "heartgold-soulsilver")!;
  save[GEN4_PARTITION + L.storageStart + 0x2000] ^= 0xff;
  data = parseSave(save);
  assert.equal(data.party[0].speciesId, 156);
  assert.equal(data.boxes[0][0].speciesId, 19);
  // Damage the newer general block: the older one (Cyndaquil) is used.
  save[GEN4_PARTITION + 0x200] ^= 0xff;
  data = parseSave(save);
  assert.equal(data.party[0].speciesId, 155);
});

test("DeSmuME's footer is ignored; damaged and unknown files are refused", () => {
  const save = buildSave("platinum", { party: [{ dex: 387, pid: 5, level: 5 }] });
  const dsv = new Uint8Array(GEN4_SAVE_SIZE + 122);
  dsv.set(save);
  assert.equal(parseSave(dsv).party[0].speciesId, 387);
  save[0x100] ^= 0xff;
  assert.throws(() => parseSave(save), SaveError);
  assert.throws(() => parseSave(new Uint8Array(GEN4_SAVE_SIZE)), SaveError);
});
