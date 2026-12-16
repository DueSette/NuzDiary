// Run with `npm test`. The saves are built here byte by byte: no real save files in the repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { experienceAtLevel, levelFromExperience } from "./experience.ts";
import { encodeGen3Text, GEN3, GEN3_SAVE_SIZE, GEN3_VERSIONS, gen3SectionChecksum, type Gen3Version } from "./gen3.ts";
import { GEN3_SPECIES } from "./gen3Species.ts";
import { parseSave, SaveError } from "./index.ts";

const ORDERS = [
  "GAEM", "GAME", "GEAM", "GEMA", "GMAE", "GMEA", "AGEM", "AGME", "AEGM", "AEMG", "AMGE", "AMEG",
  "EGAM", "EGMA", "EAGM", "EAMG", "EMGA", "EMAG", "MGAE", "MGEA", "MAGE", "MAEG", "MEGA", "MEAG",
];

const put16 = (b: Uint8Array, at: number, v: number) => { b[at] = v & 0xff; b[at + 1] = (v >>> 8) & 0xff; };
const put32 = (b: Uint8Array, at: number, v: number) => { put16(b, at, v & 0xffff); put16(b, at + 2, v >>> 16); };
const get32 = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

interface Mon {
  dex: number; pid: number; nickname: string; level: number; ot?: string; otId?: number;
  /** The species number as stored, when it isn't the original games' (a ROM hack's) */
  raw?: number;
  moves?: number[]; met?: { location: number; level: number }; egg?: boolean; corrupt?: boolean;
  item?: number;
  /** In the save's order: HP, Atk, Def, Spe, SpA, SpD */
  ivs?: number[]; evs?: number[];
  /** Inclement Emerald's stored nature (0-24) and ability slot (0-2) */
  inclement?: { nature: number; abilityNum: number };
}

/** An encrypted Pokémon, 80 bytes, or 100 with the party stats (just the level here) */
function encodeMon(m: Mon, size: number): Uint8Array {
  const out = new Uint8Array(size);
  const otId = m.otId ?? 0x0001_3039; // secret ID 1, trainer ID 12345
  put32(out, 0x00, m.pid);
  put32(out, 0x04, otId);
  out.fill(0xff, 0x08, 0x12);
  out.set(encodeGen3Text(m.nickname), 0x08);
  out[0x12] = 2; // English
  out[0x13] = 0x02; // has species
  out.fill(0xff, 0x14, 0x1b);
  out.set(encodeGen3Text(m.ot ?? "MAY"), 0x14);

  const blocks: Record<string, Uint8Array> = { G: new Uint8Array(12), A: new Uint8Array(12), E: new Uint8Array(12), M: new Uint8Array(12) };
  put16(blocks.G, 0, m.raw ?? GEN3_SPECIES.indexOf(m.dex));
  put16(blocks.G, 2, m.item ?? 0);
  put32(blocks.G, 4, experienceAtLevel(m.dex, m.level));
  (m.evs ?? []).forEach((ev, i) => (blocks.E[i] = ev));
  (m.moves ?? [33]).forEach((move, i) => put16(blocks.A, i * 2, move));
  blocks.M[1] = m.met?.location ?? 16;
  put16(blocks.M, 2, m.inclement
    ? (m.met?.level ?? m.level) | (3 << 7) | (m.inclement.nature << 10) // Inclement: Emerald, then the nature
    : (m.met?.level ?? m.level) | (3 << 7) | (4 << 11)); // Emerald, Poké Ball
  const ivBits = (m.ivs ?? []).reduce((word, iv, i) => (word | (iv << (i * 5))) >>> 0, 0);
  put32(blocks.M, 4, (ivBits | (m.egg ? 1 << 30 : 0)) >>> 0);
  if (m.inclement) put32(blocks.M, 8, m.inclement.abilityNum << 5);
  const data = new Uint8Array(48);
  [...ORDERS[m.pid % 24]].forEach((letter, i) => data.set(blocks[letter], i * 12));
  let checksum = 0;
  for (let i = 0; i < 48; i += 2) checksum = (checksum + (data[i] | (data[i + 1] << 8))) & 0xffff;
  put16(out, 0x1c, m.corrupt ? checksum ^ 1 : checksum);
  const key = (m.pid ^ otId) >>> 0;
  for (let i = 0; i < 48; i += 4) put32(out, 0x20 + i, (get32(data, i) ^ key) >>> 0);
  if (size === 100) out[0x54] = m.level;
  return out;
}

interface SaveSpec {
  version?: Gen3Version; party?: Mon[]; boxes?: Record<number, Mon[]>; badges?: number[]; female?: boolean;
  /** Emerald's encryption key, which hacks often leave at 0 */
  key?: number;
  /** Something in Emerald's part of the trainer section past Ruby/Sapphire's (Battle Frontier records) */
  frontier?: boolean;
}

/** One save slot's 14 sections, by id */
function buildSections(spec: SaveSpec): Uint8Array[] {
  const version = spec.version ?? "emerald";
  const layout = GEN3_VERSIONS[version];
  const trainer = new Uint8Array(GEN3.sectorData);
  trainer.fill(0xff, 0, 8);
  trainer.set(encodeGen3Text("MAY"), GEN3.playerName);
  trainer[GEN3.gender] = spec.female ? 1 : 0;
  put32(trainer, GEN3.trainerId, 0x0001_3039);
  put16(trainer, GEN3.playHours, 123);
  trainer[GEN3.playMinutes] = 45;
  trainer[GEN3.playSeconds] = 6;
  trainer[GEN3.dexCaught] = 0b1; // #1
  trainer[GEN3.dexSeen + 48] = 0b10; // #386 is bit 385: byte 48, bit 1
  put32(trainer, GEN3.gameCode, version === "ruby-sapphire" ? 0 : version === "firered-leafgreen" ? 1 : spec.key ?? 0xdeadbeef);
  if (spec.frontier) trainer[0xd00] = 3;

  const player = new Uint8Array(4 * GEN3.sectorData);
  const party = spec.party ?? [];
  player[layout.partyCount] = party.length;
  party.forEach((m, i) => player.set(encodeMon(m, GEN3.partyMonSize), layout.party + i * GEN3.partyMonSize));
  for (const badge of spec.badges ?? []) {
    const flag = layout.firstBadgeFlag + badge;
    player[layout.flags + (flag >> 3)] |= 1 << (flag & 7);
  }

  const pc = new Uint8Array(9 * GEN3.sectorData);
  for (const [box, mons] of Object.entries(spec.boxes ?? {})) {
    mons.forEach((m, i) => {
      const at = GEN3.boxes + ((Number(box) - 1) * GEN3.boxCapacity + i) * GEN3.boxMonSize;
      pc.set(encodeMon(m, GEN3.boxMonSize), at);
    });
  }
  const chunk = (buf: Uint8Array, i: number) => buf.subarray(i * GEN3.sectorData, (i + 1) * GEN3.sectorData);
  return [trainer, ...[0, 1, 2, 3].map((i) => chunk(player, i)), ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => chunk(pc, i))];
}

/** Writes a slot whose sectors are rotated by `rotation`, as the game does */
function writeSlot(save: Uint8Array, slot: 0 | 1, counter: number, rotation: number, sections: Uint8Array[]) {
  sections.forEach((data, id) => {
    const at = slot * GEN3.slotSize + ((id + rotation) % 14) * GEN3.sectorSize;
    save.set(data, at);
    put16(save, at + GEN3.footerId, id);
    put16(save, at + GEN3.footerChecksum, gen3SectionChecksum(save, at, GEN3.checksummed[id]));
    put32(save, at + GEN3.footerSignature, 0x08012025);
    put32(save, at + GEN3.footerCounter, counter);
  });
}

function buildSave(spec: SaveSpec, older?: SaveSpec) {
  const save = new Uint8Array(GEN3_SAVE_SIZE).fill(0xff);
  writeSlot(save, 1, 7, 5, buildSections(spec));
  if (older) writeSlot(save, 0, 6, 4, buildSections(older));
  return save;
}

test("the species table maps Hoenn's internal indexes", () => {
  assert.equal(GEN3_SPECIES[251], 251);
  assert.equal(GEN3_SPECIES[277], 252); // Treecko
  assert.equal(GEN3_SPECIES[411], 358); // Chimecho
});

test("levels from experience follow each growth curve", () => {
  for (const dex of [1, 129, 252, 290, 296, 336, 386]) {
    for (const level of [1, 2, 5, 16, 37, 50, 69, 99, 100]) {
      assert.equal(levelFromExperience(dex, experienceAtLevel(dex, level)), level, `#${dex} at ${level}`);
      if (level > 1) assert.equal(levelFromExperience(dex, experienceAtLevel(dex, level) - 1), level - 1);
    }
  }
});

test("reads the trainer, badges, Pokédex and play time from the rotated sectors", () => {
  const data = parseSave(buildSave({ badges: [0, 1, 2], female: true, party: [{ dex: 255, pid: 1, nickname: "TORCHIC", level: 5 }] }));
  assert.equal(data.generation, 3);
  assert.equal(data.version, "emerald");
  assert.deepEqual(data.trainer, { name: "MAY", id: 12345, gender: "female" });
  assert.deepEqual(data.badges, [true, true, true, false, false, false, false, false]);
  assert.deepEqual(data.dexCaught, [1]);
  assert.deepEqual(data.dexSeen, [386]);
  assert.deepEqual(data.playTime, { hours: 123, minutes: 45, seconds: 6 });
});

test("decrypts party Pokémon in every block order", () => {
  const party = Array.from({ length: 6 }, (_, i) => ({
    dex: 252 + i, pid: 0x1234_5600 + i * 5 + 1, nickname: i === 0 ? "LEAFY" : "MON", level: 10 + i,
    moves: [1, 2, 300 + i], met: { location: 16 + i, level: 5 },
  }));
  // pid % 24 hits many orders; pid % 25 the natures.
  for (let shift = 0; shift < 24; shift += 6) {
    const mons = party.map((m, i) => ({ ...m, pid: m.pid + shift * 7 + i }));
    const data = parseSave(buildSave({ party: mons }));
    assert.deepEqual(data.party.map((m) => m.speciesId), [252, 253, 254, 255, 256, 257]);
    data.party.forEach((m, i) => {
      assert.equal(m.level, 10 + i);
      assert.deepEqual(m.moves, [1, 2, 300 + i]);
      assert.equal(m.metLocation, 16 + i);
      assert.equal(m.metLevel, 5);
      assert.equal(m.pid, mons[i].pid);
    });
  }
  // Every one of the 24 block orders
  for (let pid = 0x7700; pid < 0x7700 + 24; pid++) {
    const [mon] = parseSave(buildSave({ party: [{ dex: 384, pid, nickname: "RAYQUAZA", level: 70, moves: [337] }] })).party;
    assert.deepEqual([mon.speciesId, mon.level, mon.moves[0]], [384, 70, 337], `order ${pid % 24}`);
  }
  const [leafy, other] = parseSave(buildSave({ party: [party[0], { dex: 122, pid: 25 * 3, nickname: "MR. MIME", level: 20 }] })).party;
  assert.equal(leafy.isNicknamed, true);
  assert.equal(other.isNicknamed, false);
  assert.equal(other.nature, "Hardy");
  assert.equal(leafy.otId, 12345);
  assert.equal(leafy.otName, "MAY");
});

test("boxed Pokémon get their level from experience; Eggs and corrupted ones are left out", () => {
  const data = parseSave(buildSave({
    boxes: {
      1: [{ dex: 263, pid: 11, nickname: "ZIGZAGOON", level: 3 }, { dex: 280, pid: 12, nickname: "EGG", level: 5, egg: true }],
      14: [{ dex: 350, pid: 13, nickname: "MILOTIC", level: 42 }, { dex: 129, pid: 14, nickname: "BAD", level: 5, corrupt: true }],
    },
  }));
  assert.equal(data.boxes.length, 14);
  assert.deepEqual(data.boxes[0].map((m) => [m.speciesId, m.level]), [[263, 3]]);
  assert.deepEqual(data.boxes[13].map((m) => [m.speciesId, m.level]), [[350, 42]]);
  assert.deepEqual(data.boxes[13][0].place, { kind: "box", box: 14 });
});

test("reads the newest slot, and the older one when the newest is damaged", () => {
  const newer = { party: [{ dex: 253, pid: 1, nickname: "GROVYLE", level: 16 }] };
  const older = { party: [{ dex: 252, pid: 1, nickname: "TREECKO", level: 15 }] };
  const save = buildSave(newer, older);
  assert.equal(parseSave(save).party[0].speciesId, 253);
  save[GEN3.slotSize + 3 * GEN3.sectorSize + 100] ^= 0xff;
  assert.equal(parseSave(save).party[0].speciesId, 252);
});

test("FireRed/LeafGreen and Ruby/Sapphire keep the party and badges elsewhere", () => {
  for (const version of ["firered-leafgreen", "ruby-sapphire"] as const) {
    const data = parseSave(buildSave({ version, badges: [7], party: [{ dex: 4, pid: 3, nickname: "CHARMANDER", level: 8 }] }));
    assert.equal(data.version, version);
    assert.equal(data.party[0].speciesId, 4);
    assert.deepEqual(data.badges.map((b, i) => (b ? i : -1)).filter((i) => i >= 0), [7]);
  }
});

test("Emerald hacks whose encryption key is 0 aren't taken for Ruby/Sapphire", () => {
  const spec = { key: 0, badges: [0, 1], party: [{ dex: 255, pid: 1, nickname: "TORCHIC", level: 5 }] };
  // Something past Ruby/Sapphire's part of the trainer section gives it away
  const withFrontier = parseSave(buildSave({ ...spec, frontier: true }));
  assert.equal(withFrontier.version, "emerald");
  assert.deepEqual(withFrontier.badges.slice(0, 3), [true, true, false]);
  // Otherwise the run's game decides
  assert.equal(parseSave(buildSave(spec)).version, "ruby-sapphire");
  assert.equal(parseSave(buildSave(spec), { game: "emerald" }).version, "emerald");
  assert.deepEqual(parseSave(buildSave(spec), { game: "emerald" }).badges.slice(0, 3), [true, true, false]);
  // A real Ruby/Sapphire save stays one, whatever the run says
  assert.equal(parseSave(buildSave({ version: "ruby-sapphire" }), { game: "ruby" }).version, "ruby-sapphire");
});

test("hacks built on the pokeemerald expansion number species in National Pokédex order", () => {
  const save = buildSave({
    key: 0,
    party: [
      { dex: 563, raw: 563, pid: 1, nickname: "COFAGRIGUS", level: 40 },
      { dex: 252, raw: 252, pid: 2, nickname: "TREECKO", level: 5 },
      { dex: 19, raw: 949, pid: 3, nickname: "RATTATA", level: 10 }, // Alolan Rattata
      { dex: 810, raw: 810, pid: 5, nickname: "GROOKEY", level: 7 }, // Gen 8, in National order
      { dex: 1, raw: 4000, pid: 4, nickname: "MYSTERY", level: 10 }, // a number nobody knows
    ],
  });
  const inclement = parseSave(save, { game: "emerald", hack: "inclement-emerald" });
  assert.deepEqual(inclement.party.map((m) => [m.speciesId, m.formName, m.level]), [[563, undefined, 40], [252, undefined, 5], [19, "Alolan", 10], [810, undefined, 7]]);
  assert.equal(inclement.unidentified, 1);
  // Read as the original Emerald, the same numbers are unknown or other species, and are counted, not dropped silently
  const original = parseSave(save, { game: "emerald" });
  assert.equal(original.party.length + (original.unidentified ?? 0), 5);
});

test("held item, IVs and EVs; Inclement Emerald's stored nature and ability slot", () => {
  const mon: Mon = {
    dex: 230, raw: 230, pid: 7, nickname: "SPLASH", level: 40, item: 273,
    ivs: [31, 0, 30, 29, 28, 27], evs: [4, 0, 0, 252, 252, 0], inclement: { nature: 15, abilityNum: 2 },
  };
  const [read] = parseSave(buildSave({ key: 0, party: [mon] }), { game: "emerald", hack: "inclement-emerald" }).party;
  assert.equal(read.rawSpecies, 230);
  assert.equal(read.heldItem, 273);
  assert.deepEqual(read.ivs, { hp: 31, atk: 0, def: 30, spe: 29, spa: 28, spd: 27 });
  assert.deepEqual(read.evs, { hp: 4, atk: 0, def: 0, spe: 252, spa: 252, spd: 0 });
  assert.equal(read.nature, "Modest"); // stored, though personality 7 % 25 would be Relaxed
  assert.equal(read.abilityNum, 2);
  // The original games take the nature from the personality value
  const [original] = parseSave(buildSave({ party: [{ dex: 258, pid: 7, nickname: "MUDKIP", level: 5 }] })).party;
  assert.equal(original.nature, "Relaxed");
});

test("extra bytes from an emulator's clock are ignored; damaged files are refused", () => {
  const save = buildSave({ party: [{ dex: 258, pid: 2, nickname: "MUDKIP", level: 5 }] });
  const withClock = new Uint8Array(GEN3_SAVE_SIZE + 16);
  withClock.set(save);
  assert.equal(parseSave(withClock).party[0].speciesId, 258);
  save[GEN3.slotSize + 100] ^= 0xff;
  assert.throws(() => parseSave(save), SaveError);
});

test("tells an Inclement Emerald save from an original Emerald one by its Pokémon", () => {
  // Inclement numbers Hoenn's Pokémon from 252 and has newer moves (Moonblast is 585)
  const inclement = buildSave({
    key: 0,
    party: [
      { dex: 252, raw: 252, pid: 2, nickname: "TREECKO", level: 12 },
      { dex: 280, raw: 280, pid: 3, nickname: "RALTS", level: 11, moves: [585] },
    ],
  });
  assert.equal(parseSave(inclement, { game: "emerald" }).detectedHack, "inclement-emerald");
  assert.equal(parseSave(inclement, { game: "emerald", hack: "inclement-emerald" }).detectedHack, "inclement-emerald");
  // The original numbering: read as Inclement's, the levels don't fit the experience
  const original = buildSave({
    party: [
      { dex: 263, pid: 2, nickname: "ZIGZAGOON", level: 30 },
      { dex: 265, pid: 3, nickname: "WURMPLE", level: 30 },
      { dex: 258, pid: 4, nickname: "MUDKIP", level: 30 },
    ],
    boxes: { 1: [{ dex: 290, pid: 5, nickname: "NINCADA", level: 30, met: { location: 16, level: 30 } }] },
  });
  assert.equal(parseSave(original, { game: "emerald", hack: "inclement-emerald" }).detectedHack, null);
  // Kanto and Johto Pokémon with old moves read the same either way
  const either = buildSave({ party: [{ dex: 25, pid: 2, nickname: "PIKACHU", level: 9 }] });
  assert.equal(parseSave(either, { game: "emerald" }).detectedHack, undefined);
});
