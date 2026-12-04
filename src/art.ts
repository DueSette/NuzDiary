// Per-game background artwork, picked by the user from their own files.
// Stored next to the save file (desktop) or in localStorage (browser), never in the repo.
// Images are kept as "data URLs" (the image bytes as base64 text), so they can travel
// through invoke() as a plain string and be used directly as a CSS background.

import { invoke, isTauri } from "@tauri-apps/api/core";

const browserKey = (gameId: string) => `nuzdiary-art-${gameId}`;

export async function loadArt(gameId: string): Promise<string | null> {
  if (isTauri()) return invoke<string | null>("load_art", { gameId });
  return localStorage.getItem(browserKey(gameId));
}

export async function saveArt(gameId: string, dataUrl: string): Promise<void> {
  // Rust's `game_id` parameter is called `gameId` here: Tauri converts the names.
  if (isTauri()) return invoke("save_art", { gameId, dataUrl });
  localStorage.setItem(browserKey(gameId), dataUrl);
}

export async function removeArt(gameId: string): Promise<void> {
  if (isTauri()) return invoke("remove_art", { gameId });
  localStorage.removeItem(browserKey(gameId));
}

/**
 * Reads an image file and shrinks it to at most `maxSize` pixels on its longest side,
 * re-encoded as JPEG. A background is faded anyway, so this keeps files small.
 */
export async function imageFileToDataUrl(file: File, maxSize = 1600): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}
