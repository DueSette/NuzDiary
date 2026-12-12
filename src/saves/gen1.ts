// Reads Pokémon Red, Blue and Yellow saves (English and other Western releases; the Japanese
// layout is different and not supported).
//
// The format, from Bulbapedia's "Save data structure (Generation I)": 32 KB of cartridge RAM in
// four 8 KB banks. Bank 1 holds the player, Pokédex, party and the box currently open; banks 2
// and 3 hold boxes 1–6 and 7–12. One checksum byte covers the main data. Nothing is encrypted.

import { GEN1_SPECIES } from "./gen1Species.ts";
import { isGbSaveNamed, isNicknamed, readFlags, readGbList, decodeGbText, type GbListEntry } from "./gameboy.ts";
import { SaveError, type SaveData, type SavePlace, type SavePokemon } from "./types.ts";

export { decodeGbText, encodeGbText } from "./gameboy.ts";

export const GEN1_SAVE_SIZE = 0x8000;

export const GEN1 = {
  playerName: 0x2598,
  dexCaught: 0x25a3,
  dexSeen: 0x25b6,
  badges: 0x2602,
  playerId: 0x2605,
  /** Low 7 bits: the open box (0-based); bit 7: the player has switched boxes at least once */
  currentBox: 0x284c,
  playHours: 0x2ced,
  playMinutes: 0x2cef,
  playSeconds: 0x2cf0,
  party: 0x2f2c,
  currentBoxData: 0x30c0,
  /** Covers playerName up to the byte before it */
  checksum: 0x3523,
  /** Boxes 1–6, then 7–12 */
  boxBanks: [0x4000, 0x6000],
  boxSize: 0x462,
  boxCapacity: 20,
  partyCapacity: 6,
  /** Party Pokémon have their stats after the 33 bytes box Pokémon have */
  partyMonSize: 44,
  boxMonSize: 33,
  nameSize: 11,
} as const;

/** One byte: the bitwise NOT of the sum of every byte in the range */
export function gen1Checksum(bytes: Uint8Array, from: number, to: number): number {
  let sum = 0;
  for (let i = from; i < to; i++) sum = (sum + bytes[i]) & 0xff;
  return ~sum & 0xff;
}

// ---------- Pokémon ----------
function readGen1Pokemon(bytes: Uint8Array, at: number, entry: GbListEntry): SavePokemon | null {
  const speciesId = GEN1_SPECIES[bytes[at]] ?? 0;
  if (!speciesId) return null;
  const otId = (bytes[at + 0x0c] << 8) | bytes[at + 0x0d];
  const dvs = (bytes[at + 0x1b] << 8) | bytes[at + 0x1c];
  return {
    speciesId,
    nickname: entry.nickname,
    isNicknamed: isNicknamed(entry.nickname, speciesId),
    // Party Pokémon keep their real level at 0x21; the one at 0x03 is only updated in the box.
    level: entry.inParty ? bytes[at + 0x21] : bytes[at + 0x03],
    otName: entry.otName,
    otId,
    pid: ((otId << 16) | dvs) >>> 0,
    moves: [0x08, 0x09, 0x0a, 0x0b].map((m) => bytes[at + m]).filter((m) => m !== 0),
    place: entry.place,
  };
}

const readList = (bytes: Uint8Array, at: number, capacity: number, monSize: number, place: SavePlace) =>
  readGbList(bytes, at, { capacity, monSize, partyMonSize: GEN1.partyMonSize, place }, readGen1Pokemon);

/** Whether these bytes look like a Red/Blue/Yellow save (its checksum is right) */
export function isGen1Save(bytes: Uint8Array): boolean {
  return (
    bytes.length >= GEN1_SAVE_SIZE &&
    gen1Checksum(bytes, GEN1.playerName, GEN1.checksum) === bytes[GEN1.checksum] &&
    isGbSaveNamed(bytes, GEN1.playerName)
  );
}

export function parseGen1(bytes: Uint8Array): SaveData {
  if (!isGen1Save(bytes)) {
    throw new SaveError("This isn't a Red, Blue or Yellow save, or it's damaged (its checksum doesn't match).");
  }
  const boxByte = bytes[GEN1.currentBox];
  const openBox = boxByte & 0x7f;
  const boxesSetUp = (boxByte & 0x80) !== 0;

  const boxes: SavePokemon[][] = [];
  for (let box = 0; box < 12; box++) {
    const place: SavePlace = { kind: "box", box: box + 1 };
    if (box === openBox) {
      // The open box lives in bank 1; its copy in banks 2–3 is only written when switching away.
      boxes.push(readList(bytes, GEN1.currentBoxData, GEN1.boxCapacity, GEN1.boxMonSize, place));
    } else if (boxesSetUp) {
      const at = GEN1.boxBanks[Math.floor(box / 6)] + (box % 6) * GEN1.boxSize;
      boxes.push(readList(bytes, at, GEN1.boxCapacity, GEN1.boxMonSize, place));
    } else {
      boxes.push([]);
    }
  }

  return {
    generation: 1,
    trainer: {
      name: decodeGbText(bytes, GEN1.playerName, GEN1.nameSize),
      id: (bytes[GEN1.playerId] << 8) | bytes[GEN1.playerId + 1],
    },
    badges: Array.from({ length: 8 }, (_, i) => (bytes[GEN1.badges] & (1 << i)) !== 0),
    dexSeen: readFlags(bytes, GEN1.dexSeen, 151),
    dexCaught: readFlags(bytes, GEN1.dexCaught, 151),
    playTime: {
      hours: bytes[GEN1.playHours],
      minutes: bytes[GEN1.playMinutes],
      seconds: bytes[GEN1.playSeconds],
    },
    party: readList(bytes, GEN1.party, GEN1.partyCapacity, GEN1.partyMonSize, { kind: "party" }),
    boxes,
  };
}
