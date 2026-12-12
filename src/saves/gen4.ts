// Reads Pokémon Diamond, Pearl, Platinum, HeartGold and SoulSilver saves (Western releases), and
// so Renegade Platinum, Sacred Gold and Storm Silver, which keep their base game's format.
//
// The format, from Bulbapedia's "Save data structure (Generation IV)", "Pokémon data structure
// (Generation IV)" and "Character encoding (Generation IV)", and pret/pokeheartgold's save.h:
// - 512 KB, two copies of the save at 0 and 0x40000. Each copy has a general block (trainer,
//   party, Pokédex...) and a storage block (the PC). The game saves the two blocks separately, so
//   the newest general block and the newest storage block can be in different copies.
// - Each block ends with a footer holding a save counter, the block's size and a CRC-16 checksum.
// - Pokémon (136 bytes, 236 in the party) keep four 32-byte blocks shuffled by their personality
//   value and encrypted with a pseudorandom sequence seeded by their checksum. Party stats (the
//   level among them) are encrypted the same way, seeded by the personality value.

import { isNicknamed } from "./gameboy.ts";
import { levelFromExperience } from "./experience.ts";
import { SaveError, type SaveData, type SavePlace, type SavePokemon } from "./types.ts";

export const GEN4_SAVE_SIZE = 0x80000;
export const GEN4_PARTITION = 0x40000;

interface Footer {
  size: number;
  /** Where in the footer the save counter, the block size and the checksum are */
  counter: number;
  blockSize: number;
  crc: number;
}
const DPPT_FOOTER: Footer = { size: 0x14, counter: 0x04, blockSize: 0x08, crc: 0x12 };
const HGSS_FOOTER: Footer = { size: 0x10, counter: 0x00, blockSize: 0x04, crc: 0x0e };

export interface Gen4Layout {
  version: "diamond-pearl" | "platinum" | "heartgold-soulsilver";
  footer: Footer;
  generalSize: number;
  storageStart: number;
  storageSize: number;
  name: number;
  trainerId: number;
  gender: number;
  badges: number;
  /** HeartGold/SoulSilver: the Kanto badges */
  badges2?: number;
  playHours: number;
  partyCount: number;
  party: number;
  /** Where box 1 starts in the storage block, and the distance between boxes */
  boxes: number;
  boxStride: number;
}

export const GEN4_LAYOUTS: Gen4Layout[] = [
  {
    version: "diamond-pearl", footer: DPPT_FOOTER, generalSize: 0xc100, storageStart: 0xc100, storageSize: 0x121e0,
    name: 0x64, trainerId: 0x74, gender: 0x7c, badges: 0x7e, playHours: 0x86, partyCount: 0x94, party: 0x98,
    boxes: 0x04, boxStride: 30 * 136,
  },
  {
    version: "platinum", footer: DPPT_FOOTER, generalSize: 0xcf2c, storageStart: 0xcf2c, storageSize: 0x121e4,
    name: 0x68, trainerId: 0x78, gender: 0x80, badges: 0x82, playHours: 0x8a, partyCount: 0x9c, party: 0xa0,
    boxes: 0x04, boxStride: 30 * 136,
  },
  {
    version: "heartgold-soulsilver", footer: HGSS_FOOTER, generalSize: 0xf628, storageStart: 0xf700, storageSize: 0x12310,
    name: 0x64, trainerId: 0x74, gender: 0x7c, badges: 0x7e, badges2: 0x83, playHours: 0x86, partyCount: 0x94,
    party: 0x98,
    // Each HeartGold/SoulSilver box is padded to 4 KB
    boxes: 0x00, boxStride: 0x1000,
  },
];

export const BOX_MON_SIZE = 136;
const PARTY_MON_SIZE = 236;
/** The Pokédex starts with this, then the caught and seen bit arrays */
const DEX_MAGIC = 0xbeefcafe;

const u16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u32 = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

/** CRC-16-CCITT (initial value 0xffff), as the games compute it */
export function crc16(bytes: Uint8Array, from: number, length: number): number {
  let crc = 0xffff;
  for (let i = from; i < from + length; i++) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

// ---------- Text ----------
// 16-bit characters; Western letters, digits and punctuation sit in 0x0120–0x01DF. 0xffff ends a name.
const CHARS = new Map<number, string>();
const ROWS: [number, string][] = [
  [0x0120, "&0123456789ABCDE"],
  [0x0130, "FGHIJKLMNOPQRSTU"],
  [0x0140, "VWXYZabcdefghijk"],
  [0x0150, "lmnopqrstuvwxyzÀ"],
  [0x0160, "ÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐ"],
  [0x0170, "ÑÒÓÔÕÖ×ØÙÚÛÜÝÞßà"],
  [0x0180, "áâãäåæçèéêëìíîïð"],
  [0x0190, "ñòóôõö÷øùúûüýþÿŒ"],
  [0x01b0, "･/‘'“”„«»()♂♀+-*"],
  [0x01c0, "#=&~:;♠♣♥♦★◎○□△◇"],
];
for (const [start, chars] of ROWS) [...chars].forEach((c, i) => CHARS.set(start + i, c));
for (const [code, c] of [[0x01a0, "œ"], [0x01a9, "¡"], [0x01aa, "¿"], [0x01ab, "!"], [0x01ac, "?"], [0x01ad, ","],
  [0x01ae, "."], [0x01af, "…"], [0x01d0, "@"], [0x01d2, "%"], [0x01de, " "]] as const) CHARS.set(code, c);

export function decodeGen4Text(bytes: Uint8Array, at: number, maxChars: number): string {
  let text = "";
  for (let i = 0; i < maxChars; i++) {
    const code = u16(bytes, at + i * 2);
    if (code === 0xffff) break;
    text += CHARS.get(code) ?? "";
  }
  return text;
}

/** For tests (building saves): the characters, then the 0xffff end */
export function encodeGen4Text(text: string): number[] {
  const byChar = new Map([...CHARS].map(([code, c]) => [c, code]));
  return [...[...text].map((c) => byChar.get(c) ?? 0x01de), 0xffff];
}

// ---------- Blocks ----------
interface Block {
  at: number;
  counter: number;
}

/** A block's copy if its footer and checksum are right */
function readBlock(bytes: Uint8Array, at: number, size: number, footer: Footer): Block | undefined {
  const f = at + size - footer.size;
  if (u32(bytes, f + footer.blockSize) !== size) return undefined;
  if (crc16(bytes, at, size - footer.size) !== u16(bytes, f + footer.crc)) return undefined;
  return { at, counter: u32(bytes, f + footer.counter) };
}

/** The newest intact copy of a block, from either half of the file */
function newestBlock(bytes: Uint8Array, start: number, size: number, footer: Footer): Block | undefined {
  const copies = [readBlock(bytes, start, size, footer), readBlock(bytes, start + GEN4_PARTITION, size, footer)];
  return copies.filter((b): b is Block => !!b).sort((a, b) => b.counter - a.counter)[0];
}

/** Which game the save is from, and its newest general block */
export function gen4Layout(bytes: Uint8Array): { layout: Gen4Layout; general: Block } | undefined {
  if (bytes.length < GEN4_SAVE_SIZE) return undefined;
  for (const layout of GEN4_LAYOUTS) {
    const general = newestBlock(bytes, 0, layout.generalSize, layout.footer);
    if (general) return { layout, general };
  }
  return undefined;
}

// ---------- Pokémon ----------
/** Position i holds the block named by the letter, for each shift value */
export const BLOCK_ORDERS = [
  "ABCD", "ABDC", "ACBD", "ACDB", "ADBC", "ADCB", "BACD", "BADC", "BCAD", "BCDA", "BDAC", "BDCA",
  "CABD", "CADB", "CBAD", "CBDA", "CDAB", "CDBA", "DABC", "DACB", "DBAC", "DBCA", "DCAB", "DCBA",
];

export const NATURES = [
  "Hardy", "Lonely", "Brave", "Adamant", "Naughty", "Bold", "Docile", "Relaxed", "Impish", "Lax",
  "Timid", "Hasty", "Serious", "Jolly", "Naive", "Modest", "Mild", "Quiet", "Bashful", "Rash",
  "Calm", "Gentle", "Sassy", "Careful", "Quirky",
];

/** XORs 16-bit words with the generator's top halves, seeded by `seed` (encrypting and decrypting are the same) */
export function gen4Crypt(bytes: Uint8Array, at: number, length: number, seed: number): Uint8Array {
  const out = new Uint8Array(length);
  let x = seed >>> 0;
  for (let i = 0; i < length; i += 2) {
    x = (Math.imul(0x41c64e6d, x) + 0x6073) >>> 0;
    const word = u16(bytes, at + i) ^ (x >>> 16);
    out[i] = word & 0xff;
    out[i + 1] = word >>> 8;
  }
  return out;
}

/** How Gen 5 differs from Gen 4 within the same 136-byte structure */
export interface NdsPokemonFormat {
  maxSpecies: number;
  decodeText: (bytes: Uint8Array, at: number, maxChars: number) => string;
  /** Gen 5 stores the nature; Gen 4 derives it from the personality value */
  storedNature: boolean;
  partyStatsSize: number;
}

const GEN4_FORMAT: NdsPokemonFormat = { maxSpecies: 493, decodeText: decodeGen4Text, storedNature: false, partyStatsSize: 100 };

/** A Gen 4 or Gen 5 Pokémon: same structure and encryption */
export function readNdsPokemon(
  bytes: Uint8Array, at: number, inParty: boolean, place: SavePlace, format: NdsPokemonFormat = GEN4_FORMAT,
): SavePokemon | null {
  const pid = u32(bytes, at);
  const checksum = u16(bytes, at + 0x06);
  if (pid === 0 && checksum === 0) return null; // empty slot
  if (u16(bytes, at + 0x04) & 0x04) return null; // Bad Egg

  const data = gen4Crypt(bytes, at + 0x08, 128, checksum);
  let sum = 0;
  for (let i = 0; i < 128; i += 2) sum = (sum + u16(data, i)) & 0xffff;
  if (sum !== checksum) return null; // corrupted: the game shows it as a Bad Egg

  const order = BLOCK_ORDERS[((pid & 0x3e000) >>> 13) % 24];
  // Offsets below are the Bulbapedia ones (0x08 = start of block A), turned into offsets in `data`.
  const field = (offset: number) => {
    const block = Math.floor((offset - 0x08) / 32);
    return order.indexOf("ABCD"[block]) * 32 + ((offset - 0x08) % 32);
  };

  const speciesId = u16(data, field(0x08));
  if (speciesId < 1 || speciesId > format.maxSpecies) return null;
  const ivWord = u32(data, field(0x38));
  if (ivWord & (1 << 30)) return null; // an Egg: not an encounter until it hatches

  const nickname = format.decodeText(data, field(0x48), 11);
  const metLevel = data[field(0x84)] & 0x7f;
  // Platinum and HeartGold/SoulSilver write the met location at 0x46; Diamond/Pearl and Gen 5 only
  // at 0x80 (Gen 5 uses 0x44–0x47 for other things).
  const metLocation = (format.storedNature ? 0 : u16(data, field(0x46))) || u16(data, field(0x80));
  const level = inParty
    ? gen4Crypt(bytes, at + BOX_MON_SIZE, format.partyStatsSize, pid)[0x8c - BOX_MON_SIZE]
    : levelFromExperience(speciesId, u32(data, field(0x10)));
  return {
    speciesId,
    nickname,
    // The game keeps a flag for it; the name check below agrees with it on Western saves.
    isNicknamed: (ivWord & 0x80000000) !== 0 && isNicknamed(nickname, speciesId),
    level,
    otName: format.decodeText(data, field(0x68), 8),
    otId: u16(data, field(0x0c)),
    pid,
    moves: [0, 2, 4, 6].map((m) => u16(data, field(0x28 + m))).filter((m) => m !== 0),
    place,
    metLocation,
    metLevel,
    nature: NATURES[format.storedNature ? data[field(0x41)] : pid % 25],
    form: data[field(0x40)] >>> 3,
  };
}

export function parseGen4(bytes: Uint8Array): SaveData {
  const found = gen4Layout(bytes);
  if (!found) {
    throw new SaveError(
      "This isn't a Diamond, Pearl, Platinum, HeartGold or SoulSilver save, or it's damaged (its checksums don't match).",
    );
  }
  const { layout, general } = found;
  const g = general.at;
  const storage = newestBlock(bytes, layout.storageStart, layout.storageSize, layout.footer);

  const partyCount = Math.min(bytes[g + layout.partyCount], 6);
  const party: SavePokemon[] = [];
  for (let i = 0; i < partyCount; i++) {
    const mon = readNdsPokemon(bytes, g + layout.party + i * PARTY_MON_SIZE, true, { kind: "party" });
    if (mon) party.push(mon);
  }

  const boxes: SavePokemon[][] = [];
  for (let box = 0; box < 18; box++) {
    const list: SavePokemon[] = [];
    // A damaged PC leaves the boxes empty rather than refusing the whole save.
    if (storage) {
      for (let slot = 0; slot < 30; slot++) {
        const at = storage.at + layout.boxes + box * layout.boxStride + slot * BOX_MON_SIZE;
        const mon = readNdsPokemon(bytes, at, false, { kind: "box", box: box + 1 });
        if (mon) list.push(mon);
      }
    }
    boxes.push(list);
  }

  // The Pokédex: found by its marker rather than a fixed place, which differs between the games.
  const dexSeen: number[] = [];
  const dexCaught: number[] = [];
  for (let at = g; at < g + layout.generalSize - 0x84; at += 4) {
    if (u32(bytes, at) !== DEX_MAGIC) continue;
    for (let i = 0; i < 493; i++) {
      const bit = 1 << (i & 7);
      if (bytes[at + 4 + (i >> 3)] & bit) dexCaught.push(i + 1);
      if (bytes[at + 0x44 + (i >> 3)] & bit) dexSeen.push(i + 1);
    }
    break;
  }

  const badgeBits = bytes[g + layout.badges] | (layout.badges2 !== undefined ? bytes[g + layout.badges2] << 8 : 0);
  return {
    generation: 4,
    version: layout.version,
    trainer: {
      name: decodeGen4Text(bytes, g + layout.name, 8),
      id: u16(bytes, g + layout.trainerId),
      gender: bytes[g + layout.gender] === 1 ? "female" : "male",
    },
    badges: Array.from({ length: layout.badges2 !== undefined ? 16 : 8 }, (_, i) => (badgeBits & (1 << i)) !== 0),
    dexSeen,
    dexCaught,
    playTime: {
      hours: u16(bytes, g + layout.playHours),
      minutes: bytes[g + layout.playHours + 2],
      seconds: bytes[g + layout.playHours + 3],
    },
    party,
    boxes,
  };
}
