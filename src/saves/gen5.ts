// Reads Pokémon Black, White, Black 2 and White 2 saves (Western releases), and so Blaze Black 2
// and Volt White 2 Redux, which keep their base game's format.
//
// The format, from Project Pokémon's "BW Save Structure", "B2W2 Save Structure" and "BW PK5
// Structure" docs:
// - 512 KB. The save is a list of blocks at fixed places (boxes, party, trainer...), each with a
//   CRC-16 checksum; a checksum table after the last block repeats them all. A backup copy of the
//   whole list follows (at 0x24000 in Black/White, 0x26000 in Black 2/White 2).
// - Pokémon use Gen 4's structure and encryption (see gen4.ts), with names in UTF-16, the nature
//   stored rather than worked out, and the met location only in its Diamond/Pearl place.

import { BOX_MON_SIZE, crc16, readNdsPokemon, type NdsPokemonFormat } from "./gen4.ts";
import { SaveError, type SaveData, type SavePokemon } from "./types.ts";

export const GEN5_SAVE_SIZE = 0x80000;

interface BlockSpec {
  at: number;
  size: number;
  /** Its entry in the checksum table */
  index: number;
}

export interface Gen5Layout {
  version: "black-white" | "black2-white2";
  backup: number;
  checksumTable: BlockSpec;
  trainer: BlockSpec;
  /** Money and badges */
  misc: BlockSpec;
  dex: BlockSpec;
}

/** The same in both pairs of games */
export const GEN5_SHARED = {
  box: (n: number): BlockSpec => ({ at: 0x400 + n * 0x1000, size: 0xff0, index: n + 1 }),
  party: { at: 0x18e00, size: 0x534, index: 26 } as BlockSpec,
  partyCount: 0x04,
  partyMons: 0x08,
  partyMonSize: 220,
  // In the trainer block
  name: 0x04,
  trainerId: 0x14,
  gender: 0x21,
  playHours: 0x24,
  // In the misc block
  badges: 0x04,
  // In the Pokédex block: caught, then seen (as four arrays: male, female, shiny male, shiny female)
  dexCaught: 0x08,
  dexSeen: 0x5c,
  dexBytes: 0x54,
} as const;

export const GEN5_LAYOUTS: Gen5Layout[] = [
  {
    version: "black2-white2", backup: 0x26000,
    checksumTable: { at: 0x25f00, size: 0x94, index: -1 },
    trainer: { at: 0x19400, size: 0xb0, index: 27 },
    misc: { at: 0x21100, size: 0xf0, index: 52 },
    dex: { at: 0x21400, size: 0x4dc, index: 54 },
  },
  {
    version: "black-white", backup: 0x24000,
    checksumTable: { at: 0x23f00, size: 0x8c, index: -1 },
    trainer: { at: 0x19400, size: 0x68, index: 27 },
    misc: { at: 0x21200, size: 0xec, index: 52 },
    dex: { at: 0x21600, size: 0x4d4, index: 55 },
  },
];

const u16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);

// ---------- Text ----------
// UTF-16, ending in 0xffff, with a few symbols in private spots.
const SYMBOLS: Record<number, string> = {
  0x246d: "♂", 0x246e: "♀", 0x246c: "…", 0x2467: "×", 0x2468: "÷", 0x2474: "◎", 0x2475: "○", 0x2476: "□",
  0x2477: "△", 0x2478: "◇", 0x2479: "♪", 0x247a: "☀", 0x247b: "☁", 0x247d: "☂", 0x2473: "★",
};

export function decodeGen5Text(bytes: Uint8Array, at: number, maxChars: number): string {
  let text = "";
  for (let i = 0; i < maxChars; i++) {
    const code = u16(bytes, at + i * 2);
    if (code === 0xffff || code === 0) break;
    text += SYMBOLS[code] ?? String.fromCharCode(code);
  }
  return text;
}

/** For tests (building saves) */
export function encodeGen5Text(text: string): number[] {
  const bySymbol = new Map(Object.entries(SYMBOLS).map(([code, c]) => [c, Number(code)]));
  return [...[...text].map((c) => bySymbol.get(c) ?? c.charCodeAt(0)), 0xffff];
}

const GEN5_FORMAT: NdsPokemonFormat = { maxSpecies: 649, decodeText: decodeGen5Text, storedNature: true, partyStatsSize: 84 };

// ---------- Blocks ----------
/** Whether the copy at `base` is intact for this layout: the table itself and the blocks we read */
function copyIsIntact(bytes: Uint8Array, base: number, layout: Gen5Layout): boolean {
  const table = layout.checksumTable;
  // The table's own checksum sits 0x0e bytes past its end.
  if (crc16(bytes, base + table.at, table.size) !== u16(bytes, base + table.at + table.size + 0x0e)) return false;
  // The trainer, party and Pokédex must match the table; a damaged box only empties that box.
  return [layout.trainer, GEN5_SHARED.party, layout.misc, layout.dex].every(
    (block) => crc16(bytes, base + block.at, block.size) === u16(bytes, base + table.at + block.index * 2),
  );
}

/** Which game the save is from, and which copy (main or backup) to read */
export function gen5Layout(bytes: Uint8Array): { layout: Gen5Layout; base: number } | undefined {
  if (bytes.length < GEN5_SAVE_SIZE) return undefined;
  for (const layout of GEN5_LAYOUTS) {
    for (const base of [0, layout.backup]) {
      if (copyIsIntact(bytes, base, layout)) return { layout, base };
    }
  }
  return undefined;
}

export function parseGen5(bytes: Uint8Array): SaveData {
  const found = gen5Layout(bytes);
  if (!found) {
    throw new SaveError("This isn't a Black, White, Black 2 or White 2 save, or it's damaged (its checksums don't match).");
  }
  const { layout, base } = found;
  const S = GEN5_SHARED;
  const table = base + layout.checksumTable.at;
  const trainer = base + layout.trainer.at;
  const party = base + S.party.at;

  const partyList: SavePokemon[] = [];
  for (let i = 0; i < Math.min(bytes[party + S.partyCount], 6); i++) {
    const mon = readNdsPokemon(bytes, party + S.partyMons + i * S.partyMonSize, true, { kind: "party" }, GEN5_FORMAT);
    if (mon) partyList.push(mon);
  }

  const boxes: SavePokemon[][] = [];
  for (let box = 0; box < 24; box++) {
    const block = S.box(box);
    const list: SavePokemon[] = [];
    if (crc16(bytes, base + block.at, block.size) === u16(bytes, table + block.index * 2)) {
      for (let slot = 0; slot < 30; slot++) {
        const mon = readNdsPokemon(bytes, base + block.at + slot * BOX_MON_SIZE, false, { kind: "box", box: box + 1 }, GEN5_FORMAT);
        if (mon) list.push(mon);
      }
    }
    boxes.push(list);
  }

  const dex = base + layout.dex.at;
  const dexCaught: number[] = [];
  const dexSeen: number[] = [];
  for (let i = 0; i < 649; i++) {
    const byte = i >> 3;
    const bit = 1 << (i & 7);
    if (bytes[dex + S.dexCaught + byte] & bit) dexCaught.push(i + 1);
    const seen = [0, 1, 2, 3].some((form) => bytes[dex + S.dexSeen + form * S.dexBytes + byte] & bit);
    if (seen) dexSeen.push(i + 1);
  }

  const badgeBits = bytes[base + layout.misc.at + S.badges];
  return {
    generation: 5,
    version: layout.version,
    trainer: {
      name: decodeGen5Text(bytes, trainer + S.name, 8),
      id: u16(bytes, trainer + S.trainerId),
      gender: bytes[trainer + S.gender] === 1 ? "female" : "male",
    },
    badges: Array.from({ length: 8 }, (_, i) => (badgeBits & (1 << i)) !== 0),
    dexSeen,
    dexCaught,
    playTime: {
      hours: u16(bytes, trainer + S.playHours),
      minutes: bytes[trainer + S.playHours + 2],
      seconds: bytes[trainer + S.playHours + 3],
    },
    party: partyList,
    boxes,
  };
}
