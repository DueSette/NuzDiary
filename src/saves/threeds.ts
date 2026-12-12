// Reads the 3DS games' saves: X, Y, Omega Ruby and Alpha Sapphire (Gen 6), Sun, Moon, Ultra Sun and
// Ultra Moon (Gen 7). They need the game's decrypted "main" file, the one Citra keeps for each game
// or that save managers like Checkpoint and JKSM export from a 3DS. The raw image of a cartridge's
// chip is encrypted with the console's keys and can't be read.
//
// The format, from Project Pokémon's "X/Y Save Structure", "ORAS Save Structure" and "PKM
// Structure (X/Y)" docs, and PKHeX's block lists and checksums for Gen 7:
// - The file is a run of blocks (bag, trainer, party, Pokédex, PC...) from the start, each rounded
//   up to a 0x200-byte boundary, then a block table 0x200 bytes before the end: two save times,
//   the "BEEF" marker, then each block's length, id and CRC-16. How many blocks the table lists
//   tells the games apart. Gen 6 and Gen 7 use different CRC-16 variants.
// - Pokémon are 232 bytes (260 in the party), shuffled and encrypted like Gen 4's but with 56-byte
//   blocks, both seeded by the Pokémon's encryption constant. Gen 7 keeps Gen 6's structure.

import { BLOCK_ORDERS, crc16, gen4Crypt, NATURES } from "./gen4.ts";
import { isNicknamed } from "./gameboy.ts";
import { levelFromExperience } from "./experience.ts";
import { SaveError, type SaveData, type SavePlace, type SavePokemon } from "./types.ts";

const u16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u32 = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

/** Gen 7's CRC-16: the reflected variant (polynomial 0xa001), starting from and inverted with 0xffff */
export function crc16Gen7(bytes: Uint8Array, from: number, length: number): number {
  let crc = 0xffff;
  for (let i = from; i < from + length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
  }
  return ~crc & 0xffff;
}

export const THREEDS = {
  /** The table sits this far from the end of the file */
  tableFromEnd: 0x200,
  /** Where the "BEEF" marker is in the table, and the value it reads as */
  tableMarker: 0x10,
  marker: 0x42454546,
  tableEntries: 0x14,
  entrySize: 8,
  blockAlign: 0x200,
  boxMonSize: 232,
  partyMonSize: 260,
  partyCount: 6 * 260,
  // In the trainer block
  trainerId: 0x00,
  gender: 0x05,
  // In the Gen 6 Pokédex block
  dexCaught: 0x08,
  /** Four arrays: seen male, female, shiny male, shiny female */
  dexSeen: 0x68,
  dexBytes: 0x60,
  /** Gen 6: in the block that holds money */
  badges: 0x0c,
} as const;

export interface ThreeDsVersion {
  generation: 6 | 7;
  version: string;
  checksum: (bytes: Uint8Array, from: number, length: number) => number;
  blocks: { trainer: number; party: number; pc: number; playTime: number; dex?: number; money?: number };
  /** Where the trainer's name is in the trainer block */
  name: number;
  boxCount: number;
  maxSpecies: number;
}

/** By how many blocks the table lists */
export const THREEDS_VERSIONS: Record<number, ThreeDsVersion> = {
  0x37: {
    generation: 6, version: "x-y", checksum: crc16, name: 0x48, boxCount: 31, maxSpecies: 721,
    blocks: { playTime: 0x06, money: 0x0b, trainer: 0x11, party: 0x12, dex: 0x14, pc: 0x35 },
  },
  0x3b: {
    generation: 6, version: "omegaruby-alphasapphire", checksum: crc16, name: 0x48, boxCount: 31, maxSpecies: 721,
    blocks: { playTime: 0x06, money: 0x0b, trainer: 0x11, party: 0x12, dex: 0x14, pc: 0x38 },
  },
  // Gen 7 has no badges (its island trials are kept elsewhere) and a Pokédex we don't read yet.
  0x25: {
    generation: 7, version: "sun-moon", checksum: crc16Gen7, name: 0x38, boxCount: 32, maxSpecies: 807,
    blocks: { trainer: 3, party: 4, pc: 14, playTime: 16 },
  },
  0x27: {
    generation: 7, version: "ultrasun-ultramoon", checksum: crc16Gen7, name: 0x38, boxCount: 32, maxSpecies: 807,
    blocks: { trainer: 3, party: 4, pc: 14, playTime: 16 },
  },
};

interface Block {
  at: number;
  length: number;
  crc: number;
}

interface ThreeDsSave extends ThreeDsVersion {
  /** Block id → where it is */
  table: Map<number, Block>;
}

/** Finds the block table at the end of the file and works out where every block is */
export function threeDsSave(bytes: Uint8Array): ThreeDsSave | undefined {
  if (bytes.length < 0x60000 || bytes.length > 0x80000) return undefined;
  const table = bytes.length - THREEDS.tableFromEnd;
  if (u32(bytes, table + THREEDS.tableMarker) !== THREEDS.marker) return undefined;
  const entries: { length: number; crc: number }[] = [];
  for (let at = table + THREEDS.tableEntries; at + THREEDS.entrySize <= bytes.length; at += THREEDS.entrySize) {
    const length = u32(bytes, at);
    if (length === 0 || u16(bytes, at + 4) !== entries.length) break;
    entries.push({ length, crc: u16(bytes, at + 6) });
  }
  const known = THREEDS_VERSIONS[entries.length];
  if (!known) return undefined;
  const blocks = new Map<number, Block>();
  let at = 0;
  for (const [id, e] of entries.entries()) {
    blocks.set(id, { at, length: e.length, crc: e.crc });
    at += Math.ceil(e.length / THREEDS.blockAlign) * THREEDS.blockAlign;
  }
  if (at > table) return undefined;
  return { ...known, table: blocks };
}

// ---------- Text ----------
// UTF-16 ending in 0; the gender symbols sit in private spots.
const SYMBOLS: Record<number, string> = { 0xe08e: "♂", 0xe08f: "♀" };

export function decode3dsText(bytes: Uint8Array, at: number, maxChars: number): string {
  let text = "";
  for (let i = 0; i < maxChars; i++) {
    const code = u16(bytes, at + i * 2);
    if (code === 0) break;
    text += SYMBOLS[code] ?? String.fromCharCode(code);
  }
  return text;
}

export function encode3dsText(text: string): number[] {
  const bySymbol = new Map(Object.entries(SYMBOLS).map(([code, c]) => [c, Number(code)]));
  return [...[...text].map((c) => bySymbol.get(c) ?? c.charCodeAt(0)), 0];
}

// ---------- Pokémon ----------
function read3dsPokemon(bytes: Uint8Array, at: number, inParty: boolean, place: SavePlace, save: ThreeDsVersion): SavePokemon | null {
  const ec = u32(bytes, at);
  const checksum = u16(bytes, at + 0x06);
  if (ec === 0 && checksum === 0) return null; // empty slot

  const data = gen4Crypt(bytes, at + 0x08, 224, ec);
  let sum = 0;
  for (let i = 0; i < 224; i += 2) sum = (sum + u16(data, i)) & 0xffff;
  if (sum !== checksum) return null;

  const order = BLOCK_ORDERS[((ec >>> 13) & 31) % 24];
  // Offsets are the documented ones (0x08 = start of block A), turned into offsets in `data`.
  const field = (offset: number) => {
    const block = Math.floor((offset - 0x08) / 56);
    return order.indexOf("ABCD"[block]) * 56 + ((offset - 0x08) % 56);
  };

  const speciesId = u16(data, field(0x08));
  if (speciesId < 1 || speciesId > save.maxSpecies) return null;
  const ivWord = u32(data, field(0x74));
  if (ivWord & (1 << 30)) return null; // an Egg

  const nickname = decode3dsText(data, field(0x40), 12);
  const level = inParty
    ? gen4Crypt(bytes, at + THREEDS.boxMonSize, 28, ec)[0xec - THREEDS.boxMonSize]
    : levelFromExperience(speciesId, u32(data, field(0x10)));
  return {
    speciesId,
    nickname,
    isNicknamed: (ivWord & 0x80000000) !== 0 && isNicknamed(nickname, speciesId),
    level,
    otName: decode3dsText(data, field(0xb0), 12),
    // Gen 7 shows the six-digit form, as for the trainer
    otId: save.generation === 7 ? u32(data, field(0x0c)) % 1_000_000 : u16(data, field(0x0c)),
    // The personality value, not the encryption constant: it's what stays the same for life
    pid: u32(data, field(0x18)),
    moves: [0, 2, 4, 6].map((m) => u16(data, field(0x5a + m))).filter((m) => m !== 0),
    place,
    metLocation: u16(data, field(0xda)),
    metLevel: data[field(0xdd)] & 0x7f,
    nature: NATURES[data[field(0x1c)]],
    form: data[field(0x1d)] >>> 3,
  };
}

export function parse3ds(bytes: Uint8Array): SaveData {
  const save = threeDsSave(bytes);
  const intact = (id: number | undefined) => {
    const block = id === undefined ? undefined : save?.table.get(id);
    return !!block && save!.checksum(bytes, block.at, block.length) === block.crc;
  };
  if (!save || !intact(save.blocks.trainer) || !intact(save.blocks.party)) {
    throw new SaveError(
      "This isn't a save from X, Y, Omega Ruby, Alpha Sapphire, Sun, Moon, Ultra Sun or Ultra Moon, or it's " +
        "damaged. Use the game's decrypted main file (from Citra, Checkpoint or JKSM), not a raw cartridge dump.",
    );
  }
  const at = (id: number) => save.table.get(id)!.at;
  const card = at(save.blocks.trainer);
  const partyAt = at(save.blocks.party);

  const party: SavePokemon[] = [];
  for (let i = 0; i < Math.min(bytes[partyAt + THREEDS.partyCount], 6); i++) {
    const mon = read3dsPokemon(bytes, partyAt + i * THREEDS.partyMonSize, true, { kind: "party" }, save);
    if (mon) party.push(mon);
  }

  // A damaged PC, Pokédex or play time leaves just that part empty.
  const boxes: SavePokemon[][] = [];
  const pcIntact = intact(save.blocks.pc);
  for (let box = 0; box < save.boxCount; box++) {
    const list: SavePokemon[] = [];
    for (let slot = 0; pcIntact && slot < 30; slot++) {
      const monAt = at(save.blocks.pc) + (box * 30 + slot) * THREEDS.boxMonSize;
      const mon = read3dsPokemon(bytes, monAt, false, { kind: "box", box: box + 1 }, save);
      if (mon) list.push(mon);
    }
    boxes.push(list);
  }

  const dexCaught: number[] = [];
  const dexSeen: number[] = [];
  if (save.blocks.dex !== undefined && intact(save.blocks.dex)) {
    const dex = at(save.blocks.dex);
    for (let i = 0; i < save.maxSpecies; i++) {
      const byte = i >> 3;
      const bit = 1 << (i & 7);
      if (bytes[dex + THREEDS.dexCaught + byte] & bit) dexCaught.push(i + 1);
      if ([0, 1, 2, 3].some((n) => bytes[dex + THREEDS.dexSeen + n * THREEDS.dexBytes + byte] & bit)) dexSeen.push(i + 1);
    }
  }

  const badgeBits = save.blocks.money !== undefined && intact(save.blocks.money) ? bytes[at(save.blocks.money) + THREEDS.badges] : 0;
  const time = at(save.blocks.playTime);
  const id32 = u32(bytes, card + THREEDS.trainerId);
  return {
    generation: save.generation,
    version: save.version,
    trainer: {
      name: decode3dsText(bytes, card + save.name, 12),
      // Gen 7 shows a six-digit ID made from the full 32-bit one
      id: save.generation === 7 ? id32 % 1_000_000 : id32 & 0xffff,
      gender: bytes[card + THREEDS.gender] === 1 ? "female" : "male",
    },
    badges: save.generation === 6 ? Array.from({ length: 8 }, (_, i) => (badgeBits & (1 << i)) !== 0) : [],
    dexSeen,
    dexCaught,
    playTime: intact(save.blocks.playTime)
      ? { hours: u16(bytes, time), minutes: bytes[time + 2], seconds: bytes[time + 3] }
      : undefined,
    party,
    boxes,
  };
}
