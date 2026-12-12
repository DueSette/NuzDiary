// Reads Pokémon X, Y, Omega Ruby and Alpha Sapphire saves: the decrypted "main" file that Citra
// keeps for each game, or that save managers like Checkpoint and JKSM export from a 3DS. The raw
// image of a cartridge's chip is encrypted with the console's keys and can't be read.
//
// The format, from Project Pokémon's "X/Y Save Structure", "ORAS Save Structure" and "PKM
// Structure (X/Y)" docs:
// - The file is a run of blocks (bag, trainer, party, Pokédex, PC...), each starting on a
//   0x200-byte boundary, then a block table: a header ending in the 0xBEEF marker, then each
//   block's length, id and CRC-16. Omega Ruby/Alpha Sapphire have more blocks than X/Y.
// - Pokémon are 232 bytes (260 in the party), shuffled and encrypted like Gen 4's but with 56-byte
//   blocks, both seeded by the Pokémon's encryption constant.

import { BLOCK_ORDERS, crc16, gen4Crypt, NATURES } from "./gen4.ts";
import { isNicknamed } from "./gameboy.ts";
import { levelFromExperience } from "./experience.ts";
import { SaveError, type SaveData, type SavePlace, type SavePokemon } from "./types.ts";

const u16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u32 = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

export const GEN6 = {
  /** The block table's header: two save times, then the marker */
  tableMarker: 0x10,
  tableEntries: 0x14,
  entrySize: 8,
  blockAlign: 0x200,
  boxMonSize: 232,
  partyMonSize: 260,
  // Block ids, the same in both pairs of games except the PC
  playTimeBlock: 0x06,
  /** Money and badges */
  situationBlock: 0x0b,
  trainerCardBlock: 0x11,
  partyBlock: 0x12,
  dexBlock: 0x14,
  // In the blocks
  badges: 0x0c,
  trainerId: 0x00,
  gender: 0x05,
  name: 0x48,
  partyCount: 6 * 260,
  dexCaught: 0x08,
  /** Four arrays: seen male, female, shiny male, shiny female */
  dexSeen: 0x68,
  dexBytes: 0x60,
} as const;

/** By how many blocks the table lists */
export const GEN6_VERSIONS = {
  0x37: { version: "x-y", pcBlock: 0x35 },
  0x3b: { version: "omegaruby-alphasapphire", pcBlock: 0x38 },
} as const;

interface Gen6Blocks {
  version: string;
  pcBlock: number;
  /** Block id → where it starts and how long it is */
  blocks: Map<number, { at: number; length: number; crc: number }>;
}

/** Finds the block table (at the end of the file) and works out where every block is */
export function gen6Blocks(bytes: Uint8Array): Gen6Blocks | undefined {
  if (bytes.length < 0x60000 || bytes.length > 0x80000) return undefined;
  // The table sits in the last 0x200 bytes on the files we know of; look a little further to be safe.
  for (let table = bytes.length - 0x200; table >= bytes.length - 0x1000 && table >= 0; table -= 0x200) {
    if (u16(bytes, table + GEN6.tableMarker) !== 0xbeef) continue;
    const entries: { id: number; length: number; crc: number }[] = [];
    for (let at = table + GEN6.tableEntries; at + GEN6.entrySize <= bytes.length; at += GEN6.entrySize) {
      const length = u32(bytes, at);
      const id = u16(bytes, at + 4);
      if (length === 0 || id !== entries.length) break;
      entries.push({ id, length, crc: u16(bytes, at + 6) });
    }
    const known = GEN6_VERSIONS[entries.length as keyof typeof GEN6_VERSIONS];
    if (!known) continue;
    // The blocks fill the file up to the table, each rounded up to a 0x200 boundary.
    const aligned = (n: number) => Math.ceil(n / GEN6.blockAlign) * GEN6.blockAlign;
    let at = table - entries.reduce((sum, e) => sum + aligned(e.length), 0);
    if (at < 0) continue;
    const blocks = new Map<number, { at: number; length: number; crc: number }>();
    for (const e of entries) {
      blocks.set(e.id, { at, length: e.length, crc: e.crc });
      at += aligned(e.length);
    }
    return { version: known.version, pcBlock: known.pcBlock, blocks };
  }
  return undefined;
}

const blockIsIntact = (bytes: Uint8Array, block: { at: number; length: number; crc: number }) =>
  crc16(bytes, block.at, block.length) === block.crc;

// ---------- Text ----------
// UTF-16 ending in 0; the gender symbols sit in private spots.
const SYMBOLS: Record<number, string> = { 0xe08e: "♂", 0xe08f: "♀" };

export function decodeGen6Text(bytes: Uint8Array, at: number, maxChars: number): string {
  let text = "";
  for (let i = 0; i < maxChars; i++) {
    const code = u16(bytes, at + i * 2);
    if (code === 0) break;
    text += SYMBOLS[code] ?? String.fromCharCode(code);
  }
  return text;
}

export function encodeGen6Text(text: string): number[] {
  const bySymbol = new Map(Object.entries(SYMBOLS).map(([code, c]) => [c, Number(code)]));
  return [...[...text].map((c) => bySymbol.get(c) ?? c.charCodeAt(0)), 0];
}

// ---------- Pokémon ----------
function readGen6Pokemon(bytes: Uint8Array, at: number, inParty: boolean, place: SavePlace): SavePokemon | null {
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
  if (speciesId < 1 || speciesId > 721) return null;
  const ivWord = u32(data, field(0x74));
  if (ivWord & (1 << 30)) return null; // an Egg

  const nickname = decodeGen6Text(data, field(0x40), 12);
  const level = inParty
    ? gen4Crypt(bytes, at + GEN6.boxMonSize, 28, ec)[0xec - GEN6.boxMonSize]
    : levelFromExperience(speciesId, u32(data, field(0x10)));
  return {
    speciesId,
    nickname,
    isNicknamed: (ivWord & 0x80000000) !== 0 && isNicknamed(nickname, speciesId),
    level,
    otName: decodeGen6Text(data, field(0xb0), 12),
    otId: u16(data, field(0x0c)),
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

export function parseGen6(bytes: Uint8Array): SaveData {
  const found = gen6Blocks(bytes);
  const need = found && [GEN6.trainerCardBlock, GEN6.partyBlock].map((id) => found.blocks.get(id)!);
  if (!found || !need!.every((b) => blockIsIntact(bytes, b))) {
    throw new SaveError(
      "This isn't an X, Y, Omega Ruby or Alpha Sapphire save, or it's damaged. Use the game's decrypted " +
        "\"main\" file (from Citra, Checkpoint or JKSM), not a raw cartridge dump.",
    );
  }
  const block = (id: number) => found.blocks.get(id)!;
  const intact = (id: number) => blockIsIntact(bytes, block(id));
  const card = block(GEN6.trainerCardBlock).at;
  const partyAt = block(GEN6.partyBlock).at;

  const party: SavePokemon[] = [];
  for (let i = 0; i < Math.min(bytes[partyAt + GEN6.partyCount], 6); i++) {
    const mon = readGen6Pokemon(bytes, partyAt + i * GEN6.partyMonSize, true, { kind: "party" });
    if (mon) party.push(mon);
  }

  const boxes: SavePokemon[][] = [];
  const pc = block(found.pcBlock);
  const pcIntact = intact(found.pcBlock);
  for (let box = 0; box < 31; box++) {
    const list: SavePokemon[] = [];
    for (let slot = 0; pcIntact && slot < 30; slot++) {
      const mon = readGen6Pokemon(bytes, pc.at + (box * 30 + slot) * GEN6.boxMonSize, false, { kind: "box", box: box + 1 });
      if (mon) list.push(mon);
    }
    boxes.push(list);
  }

  const dexCaught: number[] = [];
  const dexSeen: number[] = [];
  if (intact(GEN6.dexBlock)) {
    const dex = block(GEN6.dexBlock).at;
    for (let i = 0; i < 721; i++) {
      const byte = i >> 3;
      const bit = 1 << (i & 7);
      if (bytes[dex + GEN6.dexCaught + byte] & bit) dexCaught.push(i + 1);
      if ([0, 1, 2, 3].some((n) => bytes[dex + GEN6.dexSeen + n * GEN6.dexBytes + byte] & bit)) dexSeen.push(i + 1);
    }
  }

  const situation = block(GEN6.situationBlock);
  const badgeBits = intact(GEN6.situationBlock) ? bytes[situation.at + GEN6.badges] : 0;
  const time = block(GEN6.playTimeBlock).at;
  return {
    generation: 6,
    version: found.version,
    trainer: {
      name: decodeGen6Text(bytes, card + GEN6.name, 12),
      id: u16(bytes, card + GEN6.trainerId),
      gender: bytes[card + GEN6.gender] === 1 ? "female" : "male",
    },
    badges: Array.from({ length: 8 }, (_, i) => (badgeBits & (1 << i)) !== 0),
    dexSeen,
    dexCaught,
    playTime: intact(GEN6.playTimeBlock)
      ? { hours: u16(bytes, time), minutes: bytes[time + 2], seconds: bytes[time + 3] }
      : undefined,
    party,
    boxes,
  };
}
