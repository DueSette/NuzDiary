// Pokémon sprites: Black/White style for every species (1–649), from PokéAPI's sprites
// repository. They're Nintendo's artwork, so they're never bundled with the app or put in the
// repo: the desktop app downloads each one the first time it's shown and keeps it in its data
// folder (see load_sprite/save_sprite in src-tauri/src/lib.rs); the browser relies on its HTTP cache.

import { invoke, isTauri } from "@tauri-apps/api/core";
import speciesList from "./data/species.json";

/** Black/White has sprites for the first 649 species. */
export const MAX_SPRITE_DEX = 649;

const remoteUrl = (dex: number) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/${dex}.png`;

const dexByName = new Map(speciesList.map((name, index) => [name.toLowerCase(), index + 1]));

/** National Pokédex number for a species name, whatever its capitalisation. */
export function dexNumber(species: string): number | undefined {
  return dexByName.get(species.trim().toLowerCase());
}

// One request per sprite however many components ask for it at once.
const loading = new Map<number, Promise<string | null>>();

/** A URL an <img> can show for this Pokédex number, or null when there's no sprite. */
export function spriteUrl(dex: number): Promise<string | null> {
  if (dex < 1 || dex > MAX_SPRITE_DEX) return Promise.resolve(null);
  if (!loading.has(dex)) loading.set(dex, load(dex));
  return loading.get(dex)!;
}

async function load(dex: number): Promise<string | null> {
  try {
    const bytes = await spriteBytes(dex);
    return bytes ? await trimmed(bytes) : null;
  } catch {
    // Offline or a bad file: forget the failure so the next attempt tries again.
    loading.delete(dex);
    return null;
  }
}

/** The sprite's PNG bytes: from the disk cache when the desktop app has it, else downloaded. */
async function spriteBytes(dex: number): Promise<Uint8Array | null> {
  if (isTauri()) {
    // Rust sends the bytes as an ArrayBuffer (empty when not cached yet).
    const cached = await invoke<ArrayBuffer>("load_sprite", { dex });
    if (cached.byteLength > 0) return new Uint8Array(cached);
  }
  const response = await fetch(remoteUrl(dex));
  if (!response.ok) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  // Save for next time; a failure here only means it's downloaded again later.
  if (isTauri()) invoke("save_sprite", { dex, bytes: Array.from(bytes) }).catch(() => {});
  return bytes;
}

/**
 * Black/White sprites sit in a 96×96 frame with lots of empty space, so a small Pokémon looks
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
  if (right < 0) return URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/png" }));

  const side = Math.max(right - left, bottom - top) + 3; // a pixel of breathing room
  const square = document.createElement("canvas");
  square.width = square.height = side;
  square
    .getContext("2d")!
    .drawImage(canvas, left, top, right - left + 1, bottom - top + 1,
      Math.floor((side - (right - left + 1)) / 2), Math.floor((side - (bottom - top + 1)) / 2),
      right - left + 1, bottom - top + 1);
  const blob = await new Promise<Blob | null>((resolve) => square.toBlob(resolve, "image/png"));
  return URL.createObjectURL(blob ?? new Blob([bytes as BlobPart], { type: "image/png" }));
}
