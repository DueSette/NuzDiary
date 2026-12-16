// Reads Pokémon Ruby, Sapphire, Emerald, FireRed and LeafGreen saves (Western releases).
//
// The format, from Bulbapedia's "Save data structure (Generation III)" and pret's pokeruby,
// pokeemerald and pokefirered (include/global.h for where things sit, constants/flags.h for the
// badge flags):
// - 128 KB of flash holding two save slots of 14 sectors (4 KB each). The game writes the slots in
//   turn, so the newest one (highest save counter) is the current save.
// - Inside a slot the sectors are rotated: each sector's footer says which section it holds, and
//   has its own checksum.
// - Section 0 is the trainer (name, ID, play time, Pokédex). Sections 1–4 together are the rest of
//   the player's data (party, flags...). Sections 5–13 together are the PC.
// - Each Pokémon's main data (species, moves, met data...) is in four 12-byte blocks, shuffled by
//   the Pokémon's personality value and XOR-encrypted with it and its trainer's ID.

import { EXPANSION_HACKS, expansionSpecies } from "./expansionSpecies.ts";
import { GEN3_SPECIES } from "./gen3Species.ts";
import { isNicknamed } from "./gameboy.ts";
import { levelFromExperience } from "./experience.ts";
import { SaveError, type SaveData, type SaveHint, type SavePlace, type SavePokemon } from "./types.ts";

export const GEN3_SAVE_SIZE = 0x20000;

export const GEN3 = {
  slotSize: 0xe000,
  sectorSize: 0x1000,
  sectorCount: 14,
  /** How much of each sector is data, for the parts that span several sectors */
  sectorData: 0xf80,
  /** How many bytes each section's checksum covers, by section id */
  checksummed: [0xf2c, 0xf80, 0xf80, 0xf80, 0xf08, 0xf80, 0xf80, 0xf80, 0xf80, 0xf80, 0xf80, 0xf80, 0xf80, 0x7d0],
  footerId: 0xff4,
  footerChecksum: 0xff6,
  footerSignature: 0xff8,
  footerCounter: 0xffc,
  signature: 0x08012025,
  // Section 0 (the trainer)
  playerName: 0x00,
  gender: 0x08,
  trainerId: 0x0a,
  playHours: 0x0e,
  playMinutes: 0x10,
  playSeconds: 0x11,
  dexCaught: 0x28,
  dexSeen: 0x5c,
  /**
   * 0 on Ruby/Sapphire, 1 on FireRed/LeafGreen, Emerald's random encryption key otherwise. Hacks
   * built on Emerald often leave the key at 0, so 0 alone doesn't prove Ruby/Sapphire.
   */
  gameCode: 0xac,
  /** How much of section 0 Ruby/Sapphire use (their SaveBlock2); the game zeroes the rest */
  rsTrainerSize: 0x890,
  sectionDataSize: 0xf80,
  // PC (sections 5–13 together)
  boxes: 0x04,
  boxCount: 14,
  boxCapacity: 30,
  boxMonSize: 80,
  partyMonSize: 100,
} as const;

/** Where the versions keep things in sections 1–4 (pret's SaveBlock1) */
export const GEN3_VERSIONS = {
  "ruby-sapphire": { partyCount: 0x234, party: 0x238, flags: 0x1220, firstBadgeFlag: 0x807 },
  emerald: { partyCount: 0x234, party: 0x238, flags: 0x1270, firstBadgeFlag: 0x867 },
  "firered-leafgreen": { partyCount: 0x34, party: 0x38, flags: 0xee0, firstBadgeFlag: 0x820 },
} as const;
export type Gen3Version = keyof typeof GEN3_VERSIONS;

const NATURES = [
  "Hardy", "Lonely", "Brave", "Adamant", "Naughty", "Bold", "Docile", "Relaxed", "Impish", "Lax",
  "Timid", "Hasty", "Serious", "Jolly", "Naive", "Modest", "Mild", "Quiet", "Bashful", "Rash",
  "Calm", "Gentle", "Sassy", "Careful", "Quirky",
];

const u16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u32 = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

/** A section's checksum: 32-bit sum of its words, then the two halves added */
export function gen3SectionChecksum(bytes: Uint8Array, from: number, length: number): number {
  let sum = 0;
  for (let i = 0; i < length; i += 4) sum = (sum + u32(bytes, from + i)) >>> 0;
  return ((sum >>> 16) + (sum & 0xffff)) & 0xffff;
}

// ---------- Text ----------
const CHARS: Record<number, string> = {
  0x00: " ", 0x1b: "é", 0xab: "!", 0xac: "?", 0xad: ".", 0xae: "-", 0xb0: "…", 0xb1: "“", 0xb2: "”",
  0xb3: "‘", 0xb4: "'", 0xb5: "♂", 0xb6: "♀", 0xb8: ",", 0xba: "/",
};
for (let i = 0; i < 10; i++) CHARS[0xa1 + i] = String(i);
for (let i = 0; i < 26; i++) {
  CHARS[0xbb + i] = String.fromCharCode(65 + i);
  CHARS[0xd5 + i] = String.fromCharCode(97 + i);
}

export function decodeGen3Text(bytes: Uint8Array, at: number, length: number): string {
  let text = "";
  for (let i = at; i < at + length && bytes[i] !== 0xff; i++) text += CHARS[bytes[i]] ?? "";
  return text;
}

/** For tests (building saves) */
export function encodeGen3Text(text: string): number[] {
  const byChar = new Map(Object.entries(CHARS).map(([code, c]) => [c, Number(code)]));
  return [...text].map((c) => byChar.get(c) ?? 0x00);
}

// ---------- Save slots ----------
interface Slot {
  counter: number;
  /** Section id → the sector's offset in the file */
  sections: Map<number, number>;
}

function readSlot(bytes: Uint8Array, start: number): Slot | undefined {
  const sections = new Map<number, number>();
  let counter = -1;
  for (let s = 0; s < GEN3.sectorCount; s++) {
    const at = start + s * GEN3.sectorSize;
    if (u32(bytes, at + GEN3.footerSignature) !== GEN3.signature) return undefined;
    const id = u16(bytes, at + GEN3.footerId);
    if (id >= GEN3.sectorCount || sections.has(id)) return undefined;
    if (gen3SectionChecksum(bytes, at, GEN3.checksummed[id]) !== u16(bytes, at + GEN3.footerChecksum)) return undefined;
    const sectorCounter = u32(bytes, at + GEN3.footerCounter);
    if (counter !== -1 && sectorCounter !== counter) return undefined;
    counter = sectorCounter;
    sections.set(id, at);
  }
  return { counter, sections };
}

/** The newest slot whose 14 sectors are all intact, if any */
export function gen3Slot(bytes: Uint8Array): Slot | undefined {
  if (bytes.length < GEN3_SAVE_SIZE) return undefined;
  const slots = [readSlot(bytes, 0), readSlot(bytes, GEN3.slotSize)].filter((s): s is Slot => !!s);
  // Counters only go up; a wrapped-around 32-bit counter would take decades of saving.
  return slots.sort((a, b) => b.counter - a.counter)[0];
}

/** Sections first..last, laid end to end the way the game reassembles them */
function joinSections(bytes: Uint8Array, slot: Slot, first: number, last: number): Uint8Array {
  const out = new Uint8Array((last - first + 1) * GEN3.sectorData);
  for (let id = first; id <= last; id++) {
    const at = slot.sections.get(id)!;
    out.set(bytes.subarray(at, at + GEN3.sectorData), (id - first) * GEN3.sectorData);
  }
  return out;
}

// ---------- Pokémon ----------
/** The order of the four blocks (Growth, Attacks, EVs, Misc) for each personality value % 24 */
const BLOCK_ORDERS = [
  "GAEM", "GAME", "GEAM", "GEMA", "GMAE", "GMEA", "AGEM", "AGME", "AEGM", "AEMG", "AMGE", "AMEG",
  "EGAM", "EGMA", "EAGM", "EAMG", "EMGA", "EMAG", "MGAE", "MGEA", "MAGE", "MAEG", "MEGA", "MEAG",
];

/** A save's species number → National Pokédex number (and form), or undefined if it isn't one */
type SpeciesTable = (id: number) => { dex: number; form?: string } | undefined;

/** The original games' internal order (see gen3Species.ts) */
const originalSpecies: SpeciesTable = (id) => (GEN3_SPECIES[id] ? { dex: GEN3_SPECIES[id] } : undefined);

/** A Pokémon's 48 bytes of blocks, decrypted, and where each block starts; null for an empty slot, a Bad Egg or a corrupted one */
function decryptGen3(bytes: Uint8Array, at: number) {
  const pid = u32(bytes, at);
  const otId = u32(bytes, at + 0x04);
  const flags = bytes[at + 0x13];
  const hasSpecies = (flags & 0x02) !== 0;
  const isBadEgg = (flags & 0x01) !== 0;
  if (!hasSpecies || isBadEgg) return null;

  // Decrypt the 48 bytes of blocks: each 32-bit word XORed with personality ^ trainer ID.
  const key = (pid ^ otId) >>> 0;
  const data = new Uint8Array(48);
  for (let i = 0; i < 48; i += 4) {
    const word = (u32(bytes, at + 0x20 + i) ^ key) >>> 0;
    data[i] = word & 0xff;
    data[i + 1] = (word >>> 8) & 0xff;
    data[i + 2] = (word >>> 16) & 0xff;
    data[i + 3] = word >>> 24;
  }
  let checksum = 0;
  for (let i = 0; i < 48; i += 2) checksum = (checksum + u16(data, i)) & 0xffff;
  if (checksum !== u16(bytes, at + 0x1c)) return null; // corrupted: the game shows it as a Bad Egg

  const order = BLOCK_ORDERS[pid % 24];
  const block = (letter: string) => order.indexOf(letter) * 12;
  return { pid, otId, data, growth: block("G"), attacks: block("A"), effort: block("E"), misc: block("M") };
}

/**
 * null for an empty slot, an Egg or a corrupted Pokémon; "unidentified" for a real Pokémon whose
 * species number we don't know (a ROM hack's), so the player can be told it's missing.
 */
function readGen3Pokemon(
  bytes: Uint8Array,
  at: number,
  inParty: boolean,
  place: SavePlace,
  speciesOf: SpeciesTable,
  inclement: boolean,
): SavePokemon | null | "unidentified" {
  const decrypted = decryptGen3(bytes, at);
  if (!decrypted) return null;
  const { pid, otId, data, growth, attacks, effort, misc } = decrypted;

  const ivWord = u32(data, misc + 0x04);
  if (ivWord & (1 << 30)) return null; // an Egg: not an encounter until it hatches
  const rawSpecies = u16(data, growth);
  if (rawSpecies === 0) return null;
  const species = speciesOf(rawSpecies);
  if (!species) return "unidentified";
  const speciesId = species.dex;

  const origins = u16(data, misc + 0x02);
  const metLocation = data[misc + 0x01];
  const metLevel = origins & 0x7f; // 0: hatched from an Egg
  // IVs: 5 bits each, in the save's order HP, Atk, Def, Spe, SpA, SpD (Speed before the special stats)
  const iv = (i: number) => (ivWord >>> (i * 5)) & 0x1f;
  // Inclement Emerald changes two things (its include/pokemon.h): the nature is stored in bits 10-14
  // of the origins word, so mints can change it, and the ability slot (0-2, the hidden one too) is
  // bits 5-6 of the word after the IVs. The original games take the nature from personality % 25
  // and the slot from the IV word's top bit.
  const nature = (inclement && NATURES[(origins >>> 10) & 0x1f]) || NATURES[pid % 25];
  const abilityNum = inclement ? (u32(data, misc + 0x08) >>> 5) & 0x3 : ivWord >>> 31;
  const nickname = decodeGen3Text(bytes, at + 0x08, 10);
  return {
    speciesId,
    nickname,
    isNicknamed: isNicknamed(nickname, speciesId),
    // Only party Pokémon store their level; for boxed ones the game works it out from experience.
    level: inParty ? bytes[at + 0x54] : levelFromExperience(speciesId, u32(data, growth + 0x04)),
    otName: decodeGen3Text(bytes, at + 0x14, 7),
    otId: otId & 0xffff,
    pid,
    moves: [0, 2, 4, 6].map((m) => u16(data, attacks + m)).filter((m) => m !== 0),
    place,
    metLocation,
    metLevel,
    nature,
    formName: species.form,
    rawSpecies,
    heldItem: u16(data, growth + 0x02),
    ivs: { hp: iv(0), atk: iv(1), def: iv(2), spe: iv(3), spa: iv(4), spd: iv(5) },
    evs: {
      hp: data[effort], atk: data[effort + 1], def: data[effort + 2],
      spe: data[effort + 3], spa: data[effort + 4], spd: data[effort + 5],
    },
    abilityNum,
  };
}

/** The last move of the original games (Psycho Boost) */
const LAST_ORIGINAL_MOVE = 354;
/** The pokeemerald expansion adds moves up to Gen 8's, well under this */
const LAST_EXPANSION_MOVE = 900;

type Numbering = "original" | "expansion";

/**
 * How the save numbers its Pokémon, judged from the Pokémon themselves, so a save from another game
 * (an Inclement Emerald save picked for an Emerald run, or the other way round) is flagged before
 * it's synced. Each reading collects points for what it can't explain: a species number it doesn't
 * know, a move past its last one, a level that doesn't fit the experience (wrong species, wrong
 * growth curve). undefined when both read the Pokémon alike: Kanto and Johto species with old moves
 * have the same numbers in both.
 */
function gen3Numbering(player: Uint8Array, pc: Uint8Array, layout: (typeof GEN3_VERSIONS)[Gen3Version]): Numbering | undefined {
  const odd: Record<Numbering, number> = { original: 0, expansion: 0 };
  const tables: Record<Numbering, SpeciesTable> = { original: originalSpecies, expansion: expansionSpecies };
  const lastMove: Record<Numbering, number> = { original: LAST_ORIGINAL_MOVE, expansion: LAST_EXPANSION_MOVE };
  const check = (bytes: Uint8Array, at: number, inParty: boolean) => {
    const d = decryptGen3(bytes, at);
    if (!d || u32(d.data, d.misc + 0x04) & (1 << 30)) return; // empty, damaged or an Egg
    const raw = u16(d.data, d.growth);
    if (!raw) return;
    const moves = [0, 2, 4, 6].map((m) => u16(d.data, d.attacks + m));
    const experience = u32(d.data, d.growth + 0x04);
    const metLevel = u16(d.data, d.misc + 0x02) & 0x7f;
    for (const numbering of ["original", "expansion"] as const) {
      const species = tables[numbering](raw);
      if (!species) {
        odd[numbering] += 3;
        continue;
      }
      if (moves.some((m) => m > lastMove[numbering])) odd[numbering] += 3;
      const level = levelFromExperience(species.dex, experience);
      if ((inParty && bytes[at + 0x54] !== level) || level < metLevel) odd[numbering] += 1;
    }
  };
  const partyCount = Math.min(player[layout.partyCount], 6);
  for (let i = 0; i < partyCount; i++) check(player, layout.party + i * GEN3.partyMonSize, true);
  for (let i = 0; i < GEN3.boxCount * GEN3.boxCapacity; i++) check(pc, GEN3.boxes + i * GEN3.boxMonSize, false);

  const worse: Numbering = odd.original > odd.expansion ? "original" : "expansion";
  const better: Numbering = worse === "original" ? "expansion" : "original";
  // Only a clear difference counts: a stray odd level shouldn't flag a save
  if (odd[worse] < 2 || odd[worse] <= 2 * odd[better]) return undefined;
  return better;
}

/** Which game a save is from: see GEN3.gameCode. `expected` is the run's game, for saves that can't tell. */
export function gen3Version(bytes: Uint8Array, trainer: number, expected?: string): Gen3Version {
  const gameCode = u32(bytes, trainer + GEN3.gameCode);
  if (gameCode === 1) return "firered-leafgreen";
  if (gameCode !== 0) return "emerald";
  // Anything written past Ruby/Sapphire's part of the section is Emerald's
  for (let i = GEN3.rsTrainerSize; i < GEN3.sectionDataSize; i++) if (bytes[trainer + i] !== 0) return "emerald";
  return expected === "emerald" ? "emerald" : "ruby-sapphire";
}

/** `hint`: the run's game decides the version when the save can't (see gen3Version); its hack, how species are numbered */
export function parseGen3(bytes: Uint8Array, hint?: SaveHint): SaveData {
  const slot = gen3Slot(bytes);
  if (!slot) {
    throw new SaveError("This isn't a Ruby, Sapphire, Emerald, FireRed or LeafGreen save, or it's damaged.");
  }
  const trainer = slot.sections.get(0)!;
  const version = gen3Version(bytes, trainer, hint?.game);
  const layout = GEN3_VERSIONS[version];
  const player = joinSections(bytes, slot, 1, 4);
  const pc = joinSections(bytes, slot, 5, 13);

  // Hacks built on the pokeemerald expansion number species in National Pokédex order
  const speciesOf = hint?.hack && EXPANSION_HACKS.has(hint.hack) ? expansionSpecies : originalSpecies;
  const inclement = hint?.hack === "inclement-emerald";
  const numbering = gen3Numbering(player, pc, layout);
  // Only Emerald has a hack with its own numbering that NuzDiary knows (Inclement Emerald's)
  const detectedHack = numbering === "original" ? null : numbering === "expansion" && version === "emerald" ? "inclement-emerald" : undefined;
  let unidentified = 0;
  const keep = (mon: SavePokemon | null | "unidentified", list: SavePokemon[]) => {
    if (mon === "unidentified") unidentified++;
    else if (mon) list.push(mon);
  };

  const partyCount = Math.min(player[layout.partyCount], 6);
  const party: SavePokemon[] = [];
  for (let i = 0; i < partyCount; i++) {
    keep(readGen3Pokemon(player, layout.party + i * GEN3.partyMonSize, true, { kind: "party" }, speciesOf, inclement), party);
  }

  const boxes: SavePokemon[][] = [];
  for (let box = 0; box < GEN3.boxCount; box++) {
    const list: SavePokemon[] = [];
    for (let slotIndex = 0; slotIndex < GEN3.boxCapacity; slotIndex++) {
      const at = GEN3.boxes + (box * GEN3.boxCapacity + slotIndex) * GEN3.boxMonSize;
      keep(readGen3Pokemon(pc, at, false, { kind: "box", box: box + 1 }, speciesOf, inclement), list);
    }
    boxes.push(list);
  }

  const flag = (id: number) => (player[layout.flags + (id >> 3)] & (1 << (id & 7))) !== 0;
  const dexFlags = (at: number) => {
    const set: number[] = [];
    for (let i = 0; i < 386; i++) if (bytes[trainer + at + (i >> 3)] & (1 << (i & 7))) set.push(i + 1);
    return set;
  };
  const trainerId = u32(bytes, trainer + GEN3.trainerId);
  return {
    generation: 3,
    version,
    trainer: {
      name: decodeGen3Text(bytes, trainer + GEN3.playerName, 8),
      id: trainerId & 0xffff,
      gender: bytes[trainer + GEN3.gender] === 1 ? "female" : "male",
    },
    badges: Array.from({ length: 8 }, (_, i) => flag(layout.firstBadgeFlag + i)),
    dexSeen: dexFlags(GEN3.dexSeen),
    dexCaught: dexFlags(GEN3.dexCaught),
    playTime: {
      hours: u16(bytes, trainer + GEN3.playHours),
      minutes: bytes[trainer + GEN3.playMinutes],
      seconds: bytes[trainer + GEN3.playSeconds],
    },
    party,
    boxes,
    unidentified,
    detectedHack,
  };
}
