// The mainline Pokémon games NuzDiary knows about (generations 1–8).
// `color` is the game's "version color", used for its badge until (or when) its box art can't be shown.
// `textColor` is whichever of black/white reads best on top of that color.

import { findHack } from "./hacks";

export type Platform = "Game Boy" | "Game Boy Color" | "Game Boy Advance" | "Nintendo DS" | "Nintendo 3DS" | "Nintendo Switch";

export interface Game {
  id: string;
  name: string;
  generation: number;
  region: string;
  platform: Platform;
  color: string;
  textColor: "#ffffff" | "#1a1a1a";
}

const LIGHT = "#ffffff";
const DARK = "#1a1a1a";

export const GAMES: Game[] = [
  // Generation 1
  { id: "red", name: "Red", generation: 1, region: "Kanto", platform: "Game Boy", color: "#d1263b", textColor: LIGHT },
  { id: "blue", name: "Blue", generation: 1, region: "Kanto", platform: "Game Boy", color: "#2a5caa", textColor: LIGHT },
  { id: "yellow", name: "Yellow", generation: 1, region: "Kanto", platform: "Game Boy", color: "#f2c230", textColor: DARK },

  // Generation 2
  { id: "gold", name: "Gold", generation: 2, region: "Johto", platform: "Game Boy Color", color: "#c9a227", textColor: DARK },
  { id: "silver", name: "Silver", generation: 2, region: "Johto", platform: "Game Boy Color", color: "#aab4bf", textColor: DARK },
  { id: "crystal", name: "Crystal", generation: 2, region: "Johto", platform: "Game Boy Color", color: "#4fc3d9", textColor: DARK },

  // Generation 3
  { id: "ruby", name: "Ruby", generation: 3, region: "Hoenn", platform: "Game Boy Advance", color: "#a3122a", textColor: LIGHT },
  { id: "sapphire", name: "Sapphire", generation: 3, region: "Hoenn", platform: "Game Boy Advance", color: "#1e4fa0", textColor: LIGHT },
  { id: "emerald", name: "Emerald", generation: 3, region: "Hoenn", platform: "Game Boy Advance", color: "#1f9d55", textColor: LIGHT },
  { id: "firered", name: "FireRed", generation: 3, region: "Kanto", platform: "Game Boy Advance", color: "#e2562b", textColor: LIGHT },
  { id: "leafgreen", name: "LeafGreen", generation: 3, region: "Kanto", platform: "Game Boy Advance", color: "#5dae3e", textColor: DARK },

  // Generation 4
  { id: "diamond", name: "Diamond", generation: 4, region: "Sinnoh", platform: "Nintendo DS", color: "#7fa6d9", textColor: DARK },
  { id: "pearl", name: "Pearl", generation: 4, region: "Sinnoh", platform: "Nintendo DS", color: "#e6b7c8", textColor: DARK },
  { id: "platinum", name: "Platinum", generation: 4, region: "Sinnoh", platform: "Nintendo DS", color: "#8c8c96", textColor: LIGHT },
  { id: "heartgold", name: "HeartGold", generation: 4, region: "Johto", platform: "Nintendo DS", color: "#d4a017", textColor: DARK },
  { id: "soulsilver", name: "SoulSilver", generation: 4, region: "Johto", platform: "Nintendo DS", color: "#b9c2cc", textColor: DARK },

  // Generation 5
  { id: "black", name: "Black", generation: 5, region: "Unova", platform: "Nintendo DS", color: "#2b2b2b", textColor: LIGHT },
  { id: "white", name: "White", generation: 5, region: "Unova", platform: "Nintendo DS", color: "#f2f2f2", textColor: DARK },
  { id: "black2", name: "Black 2", generation: 5, region: "Unova", platform: "Nintendo DS", color: "#1f2f44", textColor: LIGHT },
  { id: "white2", name: "White 2", generation: 5, region: "Unova", platform: "Nintendo DS", color: "#f3e4de", textColor: DARK },

  // Generation 6
  { id: "x", name: "X", generation: 6, region: "Kalos", platform: "Nintendo 3DS", color: "#025da6", textColor: LIGHT },
  { id: "y", name: "Y", generation: 6, region: "Kalos", platform: "Nintendo 3DS", color: "#ea1a3e", textColor: LIGHT },
  { id: "omegaruby", name: "Omega Ruby", generation: 6, region: "Hoenn", platform: "Nintendo 3DS", color: "#ab2813", textColor: LIGHT },
  { id: "alphasapphire", name: "Alpha Sapphire", generation: 6, region: "Hoenn", platform: "Nintendo 3DS", color: "#26649c", textColor: LIGHT },

  // Generation 7
  { id: "sun", name: "Sun", generation: 7, region: "Alola", platform: "Nintendo 3DS", color: "#f1912b", textColor: DARK },
  { id: "moon", name: "Moon", generation: 7, region: "Alola", platform: "Nintendo 3DS", color: "#5599ca", textColor: LIGHT },
  { id: "ultrasun", name: "Ultra Sun", generation: 7, region: "Alola", platform: "Nintendo 3DS", color: "#e95b2b", textColor: LIGHT },
  { id: "ultramoon", name: "Ultra Moon", generation: 7, region: "Alola", platform: "Nintendo 3DS", color: "#226db5", textColor: LIGHT },

  // Generation 8
  { id: "sword", name: "Sword", generation: 8, region: "Galar", platform: "Nintendo Switch", color: "#00a1e9", textColor: LIGHT },
  { id: "shield", name: "Shield", generation: 8, region: "Galar", platform: "Nintendo Switch", color: "#bf004f", textColor: LIGHT },
  { id: "brilliantdiamond", name: "Brilliant Diamond", generation: 8, region: "Sinnoh", platform: "Nintendo Switch", color: "#44bae5", textColor: DARK },
  { id: "shiningpearl", name: "Shining Pearl", generation: 8, region: "Sinnoh", platform: "Nintendo Switch", color: "#da7d99", textColor: DARK },

  // Generation 9
  { id: "scarlet", name: "Scarlet", generation: 9, region: "Paldea", platform: "Nintendo Switch", color: "#e0312a", textColor: LIGHT },
  { id: "violet", name: "Violet", generation: 9, region: "Paldea", platform: "Nintendo Switch", color: "#7a3a98", textColor: LIGHT },
];

/** Whether NuzDiary can read the game's save files (not the Switch games') */
export const savesReadable = (gameId: string, hackId?: string) =>
  findGame(gameId)?.platform !== "Nintendo Switch" && !findHack(hackId)?.noSaveSync;

/** Looks up a game by id. Returns undefined if the id is unknown. */
export function findGame(id: string): Game | undefined {
  return GAMES.find((game) => game.id === id);
}

/** The games split into one list per generation, in order: [[gen 1 games], [gen 2 games], ...]. */
export function gamesByGeneration(): { generation: number; games: Game[] }[] {
  const generations = [...new Set(GAMES.map((game) => game.generation))];
  return generations.map((generation) => ({
    generation,
    games: GAMES.filter((game) => game.generation === generation),
  }));
}
