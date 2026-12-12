// Run with `npm test`. The saves are built here byte by byte: no real save files in the repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { experienceAtLevel } from "./experience.ts";
import { BLOCK_ORDERS, gen4Crypt } from "./gen4.ts";
import { crc16Gen7, encode3dsText, THREEDS, THREEDS_VERSIONS } from "./threeds.ts";
import { parseSave, SaveError } from "./index.ts";

const put16 = (b: Uint8Array, at: number, v: number) => { b[at] = v & 0xff; b[at + 1] = (v >>> 8) & 0xff; };
const put32 = (b: Uint8Array, at: number, v: number) => { put16(b, at, v & 0xffff); put16(b, at + 2, v >>> 16); };
const putText = (b: Uint8Array, at: number, text: string) => encode3dsText(text).forEach((c, i) => put16(b, at + i * 2, c));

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

type Version = "x-y" | "omegaruby-alphasapphire" | "sun-moon" | "ultrasun-ultramoon";
const FILE_SIZES: Record<Version, number> = {
  "x-y": 0x65600, "omegaruby-alphasapphire": 0x76000, "sun-moon": 0x6be00, "ultrasun-ultramoon": 0x6cc00,
};
interface Spec { party?: Mon[]; boxes?: Record<number, Mon[]>; badges?: number; female?: boolean; name?: string; id32?: number }

function buildSave(version: Version, spec: Spec, damage?: "pc" | "party" | "trainer") {
  const [countText, v] = Object.entries(THREEDS_VERSIONS).find(([, x]) => x.version === version)!;
  const count = Number(countText);
  const b = v.blocks;
  const lengths = new Map<number, number>([[b.trainer, 0x170], [b.party, 0x61c], [b.pc, v.boxCount * 30 * 232], [b.playTime, 8]]);
  if (b.dex !== undefined) lengths.set(b.dex, 0x6a0);
  if (b.money !== undefined) lengths.set(b.money, 0x140);
  for (let id = 0; id < count; id++) if (!lengths.has(id)) lengths.set(id, 0x100);

  const size = FILE_SIZES[version];
  const save = new Uint8Array(size);
  const starts: number[] = [];
  let at = 0;
  for (let id = 0; id < count; id++) {
    starts.push(at);
    at += Math.ceil(lengths.get(id)! / 0x200) * 0x200;
  }
  const card = starts[b.trainer];
  put32(save, card, spec.id32 ?? 13579);
  save[card + THREEDS.gender] = spec.female ? 1 : 0;
  putText(save, card + v.name, spec.name ?? "Serena");
  put16(save, starts[b.playTime], 88);
  save[starts[b.playTime] + 2] = 12;
  save[starts[b.playTime] + 3] = 34;
  if (b.money !== undefined) save[starts[b.money] + THREEDS.badges] = spec.badges ?? 0;
  const party = spec.party ?? [];
  party.forEach((m, i) => save.set(encodeMon(m, 260), starts[b.party] + i * 260));
  save[starts[b.party] + THREEDS.partyCount] = party.length;
  for (const [box, mons] of Object.entries(spec.boxes ?? {})) {
    mons.forEach((m, i) => save.set(encodeMon(m, 232), starts[b.pc] + ((Number(box) - 1) * 30 + i) * 232));
  }
  if (b.dex !== undefined) {
    save[starts[b.dex] + THREEDS.dexCaught] = 0b1; // caught #1
    save[starts[b.dex] + THREEDS.dexSeen + 2 * THREEDS.dexBytes + 90] = 0b1; // seen #721 as a shiny male
  }

  const table = size - 0x200;
  put32(save, table + 0x10, 0x42454546);
  for (let id = 0; id < count; id++) {
    const entry = table + 0x14 + id * 8;
    put32(save, entry, lengths.get(id)!);
    put16(save, entry + 4, id);
    put16(save, entry + 6, v.checksum(save, starts[id], lengths.get(id)!));
  }
  // Damage after the checksums are written, so the table no longer matches
  if (damage) save[starts[b[damage]] + 1] ^= 0xff;
  return save;
}

test("Gen 7's CRC-16 matches its standard check value (CRC-16/USB)", () => {
  assert.equal(crc16Gen7(new TextEncoder().encode("123456789"), 0, 9), 0xb4c8);
});

test("tells all four pairs of games apart and reads the trainer and play time", () => {
  for (const version of Object.keys(FILE_SIZES) as Version[]) {
    const data = parseSave(buildSave(version, {
      female: true, name: "Sérèna♀", id32: 0x00123456 + 1_000_000, party: [{ dex: 656, ec: 1, level: 5 }],
    }));
    const gen7 = version === "sun-moon" || version === "ultrasun-ultramoon";
    assert.equal(data.generation, gen7 ? 7 : 6, version);
    assert.equal(data.version, version);
    assert.deepEqual(data.trainer, {
      name: "Sérèna♀", gender: "female", id: gen7 ? (0x00123456 + 1_000_000) % 1_000_000 : (0x00123456 + 1_000_000) & 0xffff,
    }, version);
    assert.deepEqual(data.playTime, { hours: 88, minutes: 12, seconds: 34 });
  }
});

test("Gen 6 badges and Pokédex; Gen 7 has neither", () => {
  const xy = parseSave(buildSave("x-y", { badges: 0b10000011 }));
  assert.deepEqual(xy.badges.map((b, i) => (b ? i : -1)).filter((i) => i >= 0), [0, 1, 7]);
  assert.deepEqual(xy.dexCaught, [1]);
  assert.deepEqual(xy.dexSeen, [721]);
  const sm = parseSave(buildSave("sun-moon", {}));
  assert.deepEqual([sm.badges, sm.dexCaught, sm.dexSeen], [[], [], []]);
});

test("decrypts party Pokémon in all 24 block orders", () => {
  for (const version of ["x-y", "ultrasun-ultramoon"] as const) {
    for (let shift = 0; shift < 24; shift++) {
      const ec = ((shift << 13) | 0x4321) >>> 0;
      const dex = version === "x-y" ? 658 : 727;
      const [mon] = parseSave(buildSave(version, {
        party: [{ dex, ec, pid: 0xcafef00d, level: 36, nickname: "Ninja", ot: "Calem", nature: 13, moves: [594, 399], met: 30, metLevel: 5, form: 1 }],
      })).party;
      assert.deepEqual(
        [mon.speciesId, mon.level, mon.nickname, mon.isNicknamed, mon.otName, mon.nature, mon.moves, mon.metLocation, mon.metLevel, mon.form, mon.pid],
        [dex, 36, "Ninja", true, "Calem", "Jolly", [594, 399], 30, 5, 1, 0xcafef00d],
        `${version} shift ${shift}`,
      );
    }
  }
});

test("reads every box with levels from experience; Eggs and corrupted Pokémon are left out", () => {
  const cases = [["omegaruby-alphasapphire", 31, 384], ["sun-moon", 32, 800]] as const;
  for (const [version, boxCount, legend] of cases) {
    const data = parseSave(buildSave(version, {
      boxes: {
        1: [{ dex: 252, ec: 2, level: 5 }, { dex: 175, ec: 3, level: 1, egg: true }],
        [boxCount]: [{ dex: legend, ec: 4, level: 70 }, { dex: 129, ec: 5, level: 5, corrupt: true }],
      },
    }));
    assert.equal(data.boxes.length, boxCount);
    assert.deepEqual(data.boxes[0].map((m) => [m.speciesId, m.level, m.isNicknamed]), [[252, 5, false]]);
    assert.deepEqual(data.boxes[boxCount - 1].map((m) => [m.speciesId, m.level]), [[legend, 70]]);
    assert.deepEqual(data.boxes[boxCount - 1][0].place, { kind: "box", box: boxCount });
  }
});

test("a damaged PC empties the boxes; a damaged party or trainer refuses the file", () => {
  for (const version of ["x-y", "sun-moon"] as const) {
    const spec = { party: [{ dex: 722, ec: 1, level: 5 }], boxes: { 1: [{ dex: 734, ec: 2, level: 3 }] } };
    const data = parseSave(buildSave(version, { ...spec, party: [{ dex: 650, ec: 1, level: 5 }] }, "pc"));
    assert.equal(data.party[0].speciesId, 650);
    assert.equal(data.boxes[0].length, 0);
    assert.throws(() => parseSave(buildSave(version, spec, "party")), SaveError);
    assert.throws(() => parseSave(buildSave(version, spec, "trainer")), SaveError);
  }
});
