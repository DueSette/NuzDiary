// Box art for each game, from libretro's thumbnail collections on GitHub (the same covers
// RetroArch shows). Like sprites, it's Nintendo's artwork, so it's never bundled or put in the
// repo: it's downloaded and cached at runtime (see imageCache.ts). ROM hacks have no box art:
// GameBadge makes them a cover from their mascot instead.

import { cachedImageUrl, useImageUrl } from "./imageCache";

const GB = "Nintendo_-_Game_Boy";
const GBC = "Nintendo_-_Game_Boy_Color";
const GBA = "Nintendo_-_Game_Boy_Advance";
const DS = "Nintendo_-_Nintendo_DS";
const N3DS = "Nintendo_-_Nintendo_3DS";

/** Game id → [libretro repository, file name] of the English (USA/Europe) cover. */
const COVERS: Record<string, [string, string]> = {
  red: [GB, "Pokemon - Red Version (USA, Europe) (SGB Enhanced)"],
  blue: [GB, "Pokemon - Blue Version (USA, Europe) (SGB Enhanced)"],
  yellow: [GB, "Pokemon - Yellow Version - Special Pikachu Edition (USA, Europe) (CGB+SGB Enhanced)"],
  gold: [GBC, "Pokemon - Gold Version (USA, Europe) (SGB Enhanced) (GB Compatible)"],
  silver: [GBC, "Pokemon - Silver Version (USA, Europe) (SGB Enhanced) (GB Compatible)"],
  crystal: [GBC, "Pokemon - Crystal Version (USA, Europe) (Rev 1)"],
  ruby: [GBA, "Pokemon - Ruby Version (USA, Europe)"],
  sapphire: [GBA, "Pokemon - Sapphire Version (USA, Europe)"],
  emerald: [GBA, "Pokemon - Emerald Version (USA, Europe)"],
  firered: [GBA, "Pokemon - FireRed Version (USA, Europe)"],
  leafgreen: [GBA, "Pokemon - LeafGreen Version (USA, Europe)"],
  diamond: [DS, "Pokemon - Diamond Version (USA) (Rev 5)"],
  pearl: [DS, "Pokemon - Pearl Version (USA) (Rev 5)"],
  platinum: [DS, "Pokemon - Platinum Version (USA)"],
  heartgold: [DS, "Pokemon - HeartGold Version (USA)"],
  soulsilver: [DS, "Pokemon - SoulSilver Version (USA)"],
  black: [DS, "Pokemon - Black Version (USA, Europe) (NDSi Enhanced)"],
  white: [DS, "Pokemon - White Version (USA, Europe) (NDSi Enhanced)"],
  black2: [DS, "Pokemon - Black Version 2 (USA, Europe) (NDSi Enhanced)"],
  white2: [DS, "Pokemon - White Version 2 (USA, Europe) (NDSi Enhanced)"],
  x: [N3DS, "Pokemon X (USA) (En,Ja,Fr,De,Es,It,Ko)"],
  y: [N3DS, "Pokemon Y (USA) (En,Ja,Fr,De,Es,It,Ko)"],
  omegaruby: [N3DS, "Pokemon Omega Ruby (USA) (En,Ja,Fr,De,Es,It,Ko)"],
  alphasapphire: [N3DS, "Pokemon Alpha Sapphire (USA) (En,Ja,Fr,De,Es,It,Ko)"],
  sun: [N3DS, "Pokemon Sun (USA) (En,Ja,Fr,De,Es,It,Zh,Ko)"],
  moon: [N3DS, "Pokemon Moon (USA) (En,Ja,Fr,De,Es,It,Zh,Ko)"],
  ultrasun: [N3DS, "Pokemon Ultra Sun (USA) (En,Ja,Fr,De,Es,It,Zh,Ko)"],
  ultramoon: [N3DS, "Pokemon Ultra Moon (USA) (En,Ja,Fr,De,Es,It,Zh,Ko)"],
};

const remoteUrl = ([repo, file]: [string, string]) =>
  encodeURI(`https://raw.githubusercontent.com/libretro-thumbnails/${repo}/master/Named_Boxarts/${file}.png`);

/** A URL an <img> or CSS background can use for a game's cover, or null when there's none. */
export function boxArtUrl(gameId: string): Promise<string | null> {
  const cover = COVERS[gameId];
  return cover ? cachedImageUrl("boxart", gameId, remoteUrl(cover)) : Promise.resolve(null);
}

/** A game's cover URL for a component: null until it has loaded, or when there's none. */
export function useBoxArt(gameId: string | undefined): string | null {
  return useImageUrl(gameId ? () => boxArtUrl(gameId) : null, gameId ?? "");
}
