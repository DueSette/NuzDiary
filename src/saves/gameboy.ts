// What Red/Blue/Yellow and Gold/Silver/Crystal saves have in common: the text encoding, the
// party and box list layout, and Pokédex bit arrays. See gen1.ts and gen2.ts.

import type { SavePlace, SavePokemon } from "./types.ts";
import speciesNames from "../data/species.json" with { type: "json" };

// ---------- Text ----------
// The Game Boy games' own character set (Western releases; Gen 2 adds a few symbols we don't need).
const CHARS: Record<number, string> = {
  0x7f: " ", 0x9a: "(", 0x9b: ")", 0x9c: ":", 0x9d: ";", 0x9e: "[", 0x9f: "]",
  0xba: "é", 0xbb: "'d", 0xbc: "'l", 0xbd: "'s", 0xbe: "'t", 0xbf: "'v",
  0xe0: "'", 0xe1: "PK", 0xe2: "MN", 0xe3: "-", 0xe4: "'r", 0xe5: "'m", 0xe6: "?", 0xe7: "!",
  0xe8: ".", 0xef: "♂", 0xf0: "¥", 0xf1: "×", 0xf3: "/", 0xf4: ",", 0xf5: "♀",
};
for (let i = 0; i < 26; i++) {
  CHARS[0x80 + i] = String.fromCharCode(65 + i);
  CHARS[0xa0 + i] = String.fromCharCode(97 + i);
}
for (let i = 0; i < 10; i++) CHARS[0xf6 + i] = String(i);

export const TEXT_END = 0x50;
export const NAME_SIZE = 11;

export function decodeGbText(bytes: Uint8Array, offset: number, length: number): string {
  let text = "";
  for (let i = offset; i < offset + length && bytes[i] !== TEXT_END; i++) text += CHARS[bytes[i]] ?? "";
  return text;
}

/** For tests (building saves) */
export function encodeGbText(text: string): number[] {
  const byChar = new Map(Object.entries(CHARS).filter(([, c]) => c.length === 1).map(([code, c]) => [c, Number(code)]));
  return [...text].map((c) => byChar.get(c) ?? 0x7f);
}

/** A blank file can pass a checksum check: a real save has a player name. */
export function isGbSaveNamed(bytes: Uint8Array, nameAt: number): boolean {
  return bytes[nameAt] !== TEXT_END && bytes[nameAt] !== 0 && bytes[nameAt] !== 0xff;
}

// ---------- Pokémon ----------
const lettersOnly = (name: string) => name.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** False when the name is just the species name in the game's spelling (MR.MIME, NIDORAN♂...) */
export function isNicknamed(nickname: string, speciesId: number): boolean {
  return lettersOnly(nickname) !== lettersOnly((speciesNames as string[])[speciesId - 1] ?? "");
}

/** What a list entry knows besides the Pokémon's own bytes */
export interface GbListEntry {
  nickname: string;
  otName: string;
  inParty: boolean;
  place: SavePlace;
}

/** Gen 2's species list marks Eggs with this instead of a species */
const EGG = 0xfd;

/**
 * A party or box list: count, species list (ending in 0xff), Pokémon, OT names, nicknames.
 * Eggs are left out: they're not encounters until they hatch.
 */
export function readGbList(
  bytes: Uint8Array,
  at: number,
  list: { capacity: number; monSize: number; partyMonSize: number; place: SavePlace },
  readPokemon: (bytes: Uint8Array, at: number, entry: GbListEntry) => SavePokemon | null,
): SavePokemon[] {
  const { capacity, monSize } = list;
  const count = bytes[at];
  // Never-used boxes are blank (0x00 or 0xff): anything that isn't a valid list is empty.
  if (count > capacity || bytes[at + 1 + count] !== 0xff) return [];
  const mons = at + 2 + capacity;
  const otNames = mons + capacity * monSize;
  const nicknames = otNames + capacity * NAME_SIZE;
  const result: SavePokemon[] = [];
  for (let i = 0; i < count; i++) {
    if (bytes[at + 1 + i] === EGG) continue;
    const pokemon = readPokemon(bytes, mons + i * monSize, {
      nickname: decodeGbText(bytes, nicknames + i * NAME_SIZE, NAME_SIZE),
      otName: decodeGbText(bytes, otNames + i * NAME_SIZE, NAME_SIZE),
      inParty: monSize === list.partyMonSize,
      place: list.place,
    });
    if (pokemon) result.push(pokemon);
  }
  return result;
}

/** A bit array, bit i meaning Pokédex number i + 1 */
export function readFlags(bytes: Uint8Array, at: number, count: number): number[] {
  const set: number[] = [];
  for (let i = 0; i < count; i++) if (bytes[at + (i >> 3)] & (1 << (i & 7))) set.push(i + 1);
  return set;
}
