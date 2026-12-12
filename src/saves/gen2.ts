// Reads Pokémon Gold, Silver and Crystal saves (English and other Western releases; Japanese and
// Korean layouts differ and aren't supported).
//
// The format, from Bulbapedia's "Save data structure (Generation II)" and pret/pokecrystal's
// RAM layout: like Gen 1, 32 KB in four banks with the party and open box in bank 1, but species
// are stored by Pokédex number, there are 14 boxes and two badge sets, and Crystal records
// where, at what level and by which player each Pokémon was caught. Gold and Silver put things at
// slightly different places from Crystal. Checksums are 16-bit sums, stored little-endian.

import { isGbSaveNamed, isNicknamed, readFlags, readGbList, decodeGbText, type GbListEntry } from "./gameboy.ts";
import { SaveError, type SaveData, type SavePlace, type SavePokemon } from "./types.ts";

export const GEN2_SAVE_SIZE = 0x8000;

interface Gen2Layout {
  version: "gold-silver" | "crystal";
  johtoBadges: number;
  currentBox: number;
  party: number;
  dexCaught: number;
  dexSeen: number;
  currentBoxData: number;
  /** The checksum covers checksumFrom up to and including checksumTo */
  checksumTo: number;
  checksum: number;
  /** Must be 0x7f for the game to see a save (with 0x63 at 0x2008) */
  magic: number;
  /** Crystal only, outside the checksum: 0 boy, 1 girl */
  gender?: number;
}

export const GEN2_SHARED = {
  magic: 0x2008,
  playerId: 0x2009,
  playerName: 0x200b,
  checksumFrom: 0x2009,
  /** Boxes 1–7, then 8–14 */
  boxBanks: [0x4000, 0x6000],
  boxStride: 0x450,
  boxCapacity: 20,
  partyCapacity: 6,
  partyMonSize: 48,
  boxMonSize: 32,
} as const;

export const GEN2_LAYOUTS: Gen2Layout[] = [
  {
    version: "crystal", johtoBadges: 0x23e5, currentBox: 0x2700, party: 0x2865, dexCaught: 0x2a27,
    dexSeen: 0x2a47, currentBoxData: 0x2d10, checksumTo: 0x2b82, checksum: 0x2d0d, magic: 0x2d0f, gender: 0x3e3d,
  },
  {
    version: "gold-silver", johtoBadges: 0x23e4, currentBox: 0x2724, party: 0x288a, dexCaught: 0x2a4c,
    dexSeen: 0x2a6c, currentBoxData: 0x2d6c, checksumTo: 0x2d68, checksum: 0x2d69, magic: 0x2d6b,
  },
];

export function gen2Checksum(bytes: Uint8Array, from: number, to: number): number {
  let sum = 0;
  for (let i = from; i <= to; i++) sum = (sum + bytes[i]) & 0xffff;
  return sum;
}

/** Which Gen 2 layout these bytes are a valid save for, if any */
export function gen2Layout(bytes: Uint8Array): Gen2Layout | undefined {
  if (bytes.length < GEN2_SAVE_SIZE || bytes[GEN2_SHARED.magic] !== 0x63) return undefined;
  if (!isGbSaveNamed(bytes, GEN2_SHARED.playerName)) return undefined;
  return GEN2_LAYOUTS.find(
    (l) =>
      bytes[l.magic] === 0x7f &&
      gen2Checksum(bytes, GEN2_SHARED.checksumFrom, l.checksumTo) === (bytes[l.checksum] | (bytes[l.checksum + 1] << 8)),
  );
}

function readGen2Pokemon(bytes: Uint8Array, at: number, entry: GbListEntry): SavePokemon | null {
  const speciesId = bytes[at];
  if (speciesId < 1 || speciesId > 251) return null;
  const otId = (bytes[at + 0x06] << 8) | bytes[at + 0x07];
  const dvs = (bytes[at + 0x15] << 8) | bytes[at + 0x16];
  // Crystal's caught data: time of day (2 bits) + level (6), OT gender (1) + location (7).
  // Pokémon from Gold/Silver, trades and gifts have 0 0.
  const metLevel = bytes[at + 0x1d] & 0x3f;
  const metLocation = bytes[at + 0x1e] & 0x7f;
  return {
    speciesId,
    nickname: entry.nickname,
    isNicknamed: isNicknamed(entry.nickname, speciesId),
    level: bytes[at + 0x1f],
    otName: entry.otName,
    otId,
    pid: ((otId << 16) | dvs) >>> 0,
    moves: [0x02, 0x03, 0x04, 0x05].map((m) => bytes[at + m]).filter((m) => m !== 0),
    place: entry.place,
    ...(metLocation > 0 && { metLocation, metLevel }),
  };
}

export function parseGen2(bytes: Uint8Array): SaveData {
  const layout = gen2Layout(bytes);
  if (!layout) {
    throw new SaveError("This isn't a Gold, Silver or Crystal save, or it's damaged (its checksum doesn't match).");
  }
  const S = GEN2_SHARED;
  const list = (at: number, capacity: number, monSize: number, place: SavePlace) =>
    readGbList(bytes, at, { capacity, monSize, partyMonSize: S.partyMonSize, place }, readGen2Pokemon);

  const openBox = bytes[layout.currentBox] & 0x0f;
  const boxes: SavePokemon[][] = [];
  for (let box = 0; box < 14; box++) {
    const place: SavePlace = { kind: "box", box: box + 1 };
    // The open box lives in bank 1; its copy in banks 2–3 is only written when switching away.
    const at = box === openBox ? layout.currentBoxData : S.boxBanks[Math.floor(box / 7)] + (box % 7) * S.boxStride;
    boxes.push(list(at, S.boxCapacity, S.boxMonSize, place));
  }

  const badgeBits = (bytes[layout.johtoBadges + 1] << 8) | bytes[layout.johtoBadges];
  return {
    generation: 2,
    version: layout.version,
    trainer: {
      name: decodeGbText(bytes, S.playerName, 11),
      id: (bytes[S.playerId] << 8) | bytes[S.playerId + 1],
      gender: layout.gender !== undefined && bytes[layout.gender] === 1 ? "female" : "male",
    },
    // Johto's eight (Zephyr, Hive, Plain, Fog, Mineral, Storm, Glacier, Rising), then Kanto's
    badges: Array.from({ length: 16 }, (_, i) => (badgeBits & (1 << i)) !== 0),
    dexSeen: readFlags(bytes, layout.dexSeen, 251),
    dexCaught: readFlags(bytes, layout.dexCaught, 251),
    party: list(layout.party, S.partyCapacity, S.partyMonSize, { kind: "party" }),
    boxes,
  };
}
