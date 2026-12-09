// Pokémon sprites: Black/White style for the first 649 species, and PokéAPI's default sprites
// (3DS-era style) for the rest, from PokéAPI's sprites repository. Downloaded and cached at
// runtime like all artwork (see imageCache.ts).

import { cachedImageUrl, pngUrl } from "./imageCache";
import speciesList from "./data/species.json";

/** Black/White has sprites for the first 649 species. */
const BLACK_WHITE_LAST = 649;
const SPRITES = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon";

const remoteUrl = (dex: number) =>
  dex <= BLACK_WHITE_LAST ? `${SPRITES}/versions/generation-v/black-white/${dex}.png` : `${SPRITES}/${dex}.png`;

const dexByName = new Map(speciesList.map((name, index) => [name.toLowerCase(), index + 1]));

/** National Pokédex number for a species name, whatever its capitalisation. */
export function dexNumber(species: string): number | undefined {
  return dexByName.get(species.trim().toLowerCase());
}

/** A URL an <img> can show for this Pokédex number, or null when there's no sprite. */
export function spriteUrl(dex: number): Promise<string | null> {
  if (dex < 1 || dex > speciesList.length) return Promise.resolve(null);
  return cachedImageUrl("sprites", String(dex), remoteUrl(dex), trimmed);
}

/**
 * The sprites sit in a 96×96 frame with lots of empty space, so a small Pokémon looks
 * tiny. This crops to the visible pixels (kept square and centred) so every sprite fills its spot.
 */
async function trimmed(bytes: Uint8Array): Promise<string> {
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: "image/png" }));
  const { width, height } = bitmap;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.drawImage(bitmap, 0, 0);
  bitmap.close();

  // Find the box around every pixel that isn't fully transparent.
  const pixels = context.getImageData(0, 0, width, height).data;
  let left = width, right = -1, top = height, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] === 0) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return pngUrl(bytes);

  const side = Math.max(right - left, bottom - top) + 3; // a pixel of breathing room
  const square = document.createElement("canvas");
  square.width = square.height = side;
  square
    .getContext("2d")!
    .drawImage(canvas, left, top, right - left + 1, bottom - top + 1,
      Math.floor((side - (right - left + 1)) / 2), Math.floor((side - (bottom - top + 1)) / 2),
      right - left + 1, bottom - top + 1);
  const blob = await new Promise<Blob | null>((resolve) => square.toBlob(resolve, "image/png"));
  return blob ? URL.createObjectURL(blob) : pngUrl(bytes);
}
