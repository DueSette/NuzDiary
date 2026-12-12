// Run with `npm test`. The saves are built here byte by byte: no real save files in the repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { experienceAtLevel } from "./experience.ts";
import { BLOCK_ORDERS, crc16, gen4Crypt } from "./gen4.ts";
import { encodeGen6Text, GEN6 } from "./gen6.ts";
import { parseSave, SaveError } from "./index.ts";

const put16 = (b: Uint8Array, at: number, v: number) => { b[at] = v & 0xff; b[at + 1] = (v >>> 8) & 0xff; };
const put32 = (b: Uint8Array, at: number, v: number) => { put16(b, at, v & 0xffff); put16(b, at + 2, v >>> 16); };
const putText = (b: Uint8Array, at: number, text: string) => encodeGen6Text(text).forEach((c, i) => put16(b, at + i * 2, c));

interface Mon {
  dex: number; ec: number; pid?: number; level: number; nickname?: string; ot?: string; nature?: number;
  moves?: number[]; met?: number; metLevel?: number; form?: number; egg?: boolean; corrupt?: boolean;
}

function encodeMon(m: Mon, size: number): Uint8Array {
  const plain = new Uint8Array(224);
  const at = (offset: number) => offset - 0x08;
  put16(plain, at(0x08), m.dex);
  put16(plain, at(0x0c), 13579);
  put32(plain, at(0x10), experienceAtLevel(m.dex, m.level));
  put32(plain, at(0x18), m.pid ?? m.ec ^ 0x5a5a5a5a);
  plain[at(0x1c)] = m.nature ?? 0;
  plain[at(0x1d)] = (m.form ?? 0) << 3;
  putText(plain, at(0x40), m.nickname ?? "Species");
  (m.moves ?? [33]).forEach((move, i) => put16(plain, at(0x5a) + i * 2, move));
  put32(plain, at(0x74), (m.egg ? 1 << 30 : 0) + (m.nickname ? 0x80000000 : 0));
  putText(plain, at(0xb0), m.ot ?? "Serena");
  put16(plain, at(0xda), m.met ?? 8);
  plain[at(0xdd)] = m.metLevel ?? m.level;

  const shuffled = new Uint8Array(224);
  [...BLOCK_ORDERS[((m.ec >>> 13) & 31) % 24]].forEach((letter, i) => {
    const block = "ABCD".indexOf(letter);
    shuffled.set(plain.subarray(block * 56, block * 56 + 56), i * 56);
  });
  let checksum = 0;
  for (let i = 0; i < 224; i += 2) checksum = (checksum + (plain[i] | (plain[i + 1] << 8))) & 0xffff;
  const out = new Uint8Array(size);
  put32(out, 0, m.ec);
  put16(out, 6, m.corrupt ? checksum ^ 1 : checksum);
  out.set(gen4Crypt(shuffled, 0, 224, m.ec), 0x08);
  if (size > 232) {
    const stats = new Uint8Array(28);
    stats[0xec - 232] = m.level;
    out.set(gen4Crypt(stats, 0, 28, m.ec), 232);
  }
  return out;
}

type Version = "x-y" | "omegaruby-alphasapphire";
interface Spec { party?: Mon[]; boxes?: Record<number, Mon[]>; badges?: number; female?: boolean; name?: string }

function buildSave(version: Version, spec: Spec, damage?: number) {
  const count = version === "x-y" ? 0x37 : 0x3b;
  const pcBlock = version === "x-y" ? 0x35 : 0x38;
  const fileSize = version === "x-y" ? 0x65600 : 0x76000;
  const lengths = new Map<number, number>([
    [GEN6.playTimeBlock, 0x8], [GEN6.situationBlock, 0x140], [GEN6.trainerCardBlock, 0x170],
    [GEN6.partyBlock, 0x61c], [GEN6.dexBlock, 0x6a0], [pcBlock, 0x34ad0],
  ]);
  const aligned = (n: number) => Math.ceil(n / 0x200) * 0x200;
  const others = Array.from({ length: count }, (_, id) => id).filter((id) => !lengths.has(id) && id !== 0);
  others.forEach((id) => lengths.set(id, 0x100));
  // Block 0 takes up the rest, so the file has its real size
  const used = [...lengths.values()].reduce((s, n) => s + aligned(n), 0);
  lengths.set(0, fileSize - 0x200 - used);

  const save = new Uint8Array(fileSize);
  const starts = new Map<number, number>();
  let at = 0;
  for (let id = 0; id < count; id++) {
    starts.set(id, at);
    at += aligned(lengths.get(id)!);
  }
  const card = starts.get(GEN6.trainerCardBlock)!;
  put16(save, card + GEN6.trainerId, 13579);
  save[card + GEN6.gender] = spec.female ? 1 : 0;
  putText(save, card + GEN6.name, spec.name ?? "Serena");
  const time = starts.get(GEN6.playTimeBlock)!;
  put16(save, time, 88);
  save[time + 2] = 12;
  save[time + 3] = 34;
  save[starts.get(GEN6.situationBlock)! + GEN6.badges] = spec.badges ?? 0;
  const party = spec.party ?? [];
  const partyAt = starts.get(GEN6.partyBlock)!;
  party.forEach((m, i) => save.set(encodeMon(m, 260), partyAt + i * 260));
  save[partyAt + GEN6.partyCount] = party.length;
  for (const [box, mons] of Object.entries(spec.boxes ?? {})) {
    mons.forEach((m, i) => save.set(encodeMon(m, 232), starts.get(pcBlock)! + ((Number(box) - 1) * 30 + i) * 232));
  }
  const dex = starts.get(GEN6.dexBlock)!;
  save[dex + GEN6.dexCaught] = 0b1; // caught #1
  save[dex + GEN6.dexSeen + 2 * GEN6.dexBytes + 90] = 0b1; // seen #721 (bit 720: byte 90) as a shiny male

  if (damage !== undefined) save[starts.get(damage)! + 1] ^= 0xff;
  const table = fileSize - 0x200;
  put16(save, table + 0x10, 0xbeef);
  for (let id = 0; id < count; id++) {
    const entry = table + 0x14 + id * 8;
    put32(save, entry, lengths.get(id)!);
    put16(save, entry + 4, id);
    // A damaged block keeps the checksum it had before
    const start = starts.get(id)!;
    const original = damage === id ? save.slice(start, start + lengths.get(id)!) : undefined;
    if (original) original[1] ^= 0xff;
    put16(save, entry + 6, crc16(original ?? save, original ? 0 : start, lengths.get(id)!));
  }
  return save;
}

test("tells X/Y from Omega Ruby/Alpha Sapphire and reads the trainer, badges, Pokédex and play time", () => {
  for (const version of ["x-y", "omegaruby-alphasapphire"] as const) {
    const data = parseSave(buildSave(version, { female: true, badges: 0b10000011, name: "Sérèna♀", party: [{ dex: 656, ec: 1, level: 5 }] }));
    assert.equal(data.generation, 6);
    assert.equal(data.version, version);
    assert.deepEqual(data.trainer, { name: "Sérèna♀", id: 13579, gender: "female" });
    assert.deepEqual(data.badges.map((b, i) => (b ? i : -1)).filter((i) => i >= 0), [0, 1, 7]);
    assert.deepEqual(data.dexCaught, [1]);
    assert.deepEqual(data.dexSeen, [721]);
    assert.deepEqual(data.playTime, { hours: 88, minutes: 12, seconds: 34 });
  }
});

test("decrypts party Pokémon in all 24 block orders", () => {
  for (let shift = 0; shift < 24; shift++) {
    const ec = ((shift << 13) | 0x4321) >>> 0;
    const [mon] = parseSave(buildSave("x-y", {
      party: [{ dex: 658, ec, pid: 0xcafef00d, level: 36, nickname: "Ninja", ot: "Calem", nature: 13, moves: [594, 399], met: 30, metLevel: 5, form: 1 }],
    })).party;
    assert.deepEqual(
      [mon.speciesId, mon.level, mon.nickname, mon.isNicknamed, mon.otName, mon.nature, mon.moves, mon.metLocation, mon.metLevel, mon.form, mon.pid],
      [658, 36, "Ninja", true, "Calem", "Jolly", [594, 399], 30, 5, 1, 0xcafef00d],
      `shift ${shift}`,
    );
  }
});

test("reads all 31 boxes with levels from experience; Eggs and corrupted Pokémon are left out", () => {
  const data = parseSave(buildSave("omegaruby-alphasapphire", {
    boxes: {
      1: [{ dex: 252, ec: 2, level: 5 }, { dex: 175, ec: 3, level: 1, egg: true }],
      31: [{ dex: 384, ec: 4, level: 70 }, { dex: 129, ec: 5, level: 5, corrupt: true }],
    },
  }));
  assert.equal(data.boxes.length, 31);
  assert.deepEqual(data.boxes[0].map((m) => [m.speciesId, m.level, m.isNicknamed]), [[252, 5, false]]);
  assert.deepEqual(data.boxes[30].map((m) => [m.speciesId, m.level]), [[384, 70]]);
  assert.deepEqual(data.boxes[30][0].place, { kind: "box", box: 31 });
});

test("a damaged PC empties the boxes; a damaged party or trainer card refuses the file", () => {
  const spec = { party: [{ dex: 650, ec: 1, level: 5 }], boxes: { 1: [{ dex: 661, ec: 2, level: 3 }] } };
  const data = parseSave(buildSave("x-y", spec, 0x35));
  assert.equal(data.party[0].speciesId, 650);
  assert.equal(data.boxes[0].length, 0);
  assert.throws(() => parseSave(buildSave("x-y", spec, GEN6.partyBlock)), SaveError);
  assert.throws(() => parseSave(buildSave("x-y", spec, GEN6.trainerCardBlock)), SaveError);
});
