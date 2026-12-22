// Each game's mascot (the Pokémon on its cover), as Ken Sugimori's official artwork from
// PokéAPI's sprite repository, for the run screen's background. Like the sprites, it's
// downloaded and cached at runtime (see imageCache.ts), never bundled. ROM hacks have their
// own (`mascot` in hacks.ts).

import type { RomHack } from "./data/hacks";
import { cachedImageUrl, useImageUrl } from "./imageCache";

/** Game id → PokéAPI Pokémon id (forms such as Black Kyurem have ids above 10000). */
const MASCOTS: Record<string, number> = {
  red: 6, blue: 9, yellow: 25,
  gold: 250, silver: 249, crystal: 245,
  ruby: 383, sapphire: 382, emerald: 384, firered: 6, leafgreen: 3,
  diamond: 483, pearl: 484, platinum: 487, heartgold: 250, soulsilver: 249,
  black: 643, white: 644, black2: 10022, white2: 10023,
  x: 716, y: 717, omegaruby: 10078, alphasapphire: 10077,
  sun: 791, moon: 792, ultrasun: 10155, ultramoon: 10156,
  sword: 888, shield: 889, brilliantdiamond: 483, shiningpearl: 484, scarlet: 1007, violet: 1008,
};

const remoteUrl = (id: number) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;

/**
 * The mascot artwork URL for a game, or for a ROM hack of it, for a component: null until
 * loaded, or when there's none.
 */
export function useMascotArt(gameId: string | undefined, hack?: RomHack): string | null {
  const id = hack?.mascot ?? (gameId ? MASCOTS[gameId] : undefined);
  return useImageUrl(id ? () => cachedImageUrl("artwork", String(id), remoteUrl(id)) : null, String(id ?? ""));
}
