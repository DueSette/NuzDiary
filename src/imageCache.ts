// Artwork downloaded at runtime: Pokémon sprites, box art and item icons. It's Nintendo's, so
// it's never bundled with the app or put in the repo. The desktop app downloads each image the
// first time it's shown and keeps it in its data folder (load_image/save_image in
// src-tauri/src/lib.rs); in the browser, the HTTP cache does the same job.

import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";

/** Folders in the data folder; must match IMAGE_KINDS in lib.rs. */
export type ImageKind = "sprites" | "boxart" | "items" | "artwork" | "maps";

/**
 * The image's PNG bytes: from the disk cache when the desktop app has it, else downloaded from
 * `url` (which must allow cross-origin requests). Null when the download fails.
 */
export async function cachedImage(kind: ImageKind, name: string, url: string): Promise<Uint8Array | null> {
  if (isTauri()) {
    // Rust sends the bytes as an ArrayBuffer (empty when not cached yet).
    const cached = await invoke<ArrayBuffer>("load_image", { kind, name });
    if (cached.byteLength > 0) return new Uint8Array(cached);
  }
  const response = await fetch(url);
  if (!response.ok) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  // Save for next time; a failure here only means it's downloaded again later. Passing a
  // Uint8Array as the whole payload sends it to Rust as raw bytes rather than JSON.
  if (isTauri()) {
    invoke("save_image", bytes, { headers: { "image-kind": kind, "image-name": name } }).catch(() => {});
  }
  return bytes;
}

// One download per image however many components ask for it at once.
const urls = new Map<string, Promise<string | null>>();

/**
 * Loads an image once and returns a URL an <img> or CSS background can use, or null when
 * there's none. `make` can process the bytes (e.g. crop a sprite) and returns the URL.
 */
export function cachedImageUrl(
  kind: ImageKind,
  name: string,
  url: string,
  make: (bytes: Uint8Array) => Promise<string> = async (bytes) => pngUrl(bytes),
): Promise<string | null> {
  const key = `${kind}/${name}`;
  if (!urls.has(key)) {
    urls.set(
      key,
      cachedImage(kind, name, url)
        .then((bytes) => (bytes ? make(bytes) : null))
        .catch(() => {
          urls.delete(key); // offline or a bad file: try again next time
          return null;
        }),
    );
  }
  return urls.get(key)!;
}

/** An object URL for PNG bytes. */
export const pngUrl = (bytes: Uint8Array) => URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/png" }));

/** For components: the URL from `load`, null until it arrives (or when there's none). */
export function useImageUrl(load: (() => Promise<string | null>) | null, key: string): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    load?.().then((u) => !cancelled && setUrl(u));
    return () => {
      cancelled = true;
    };
    // `key` identifies the image; `load` is a new function on every render.
  }, [key]);
  return url;
}
