// Each game's region map (the illustrated map from its guide/art), for the home page's
// backgrounds. From Bulbapedia's image archive. Like box art it's Nintendo's artwork, so it's
// never bundled or put in the repo: it's downloaded and cached at runtime (see imageCache.ts).

import { findHack } from "./data/hacks";
import { cachedImageUrl, useImageUrl } from "./imageCache";

const ARCHIVE = "https://archives.bulbagarden.net/media/upload/";

/** Game id → its file in Bulbapedia's archive (folder and file name). */
const MAPS: Record<string, string> = {
  red: "5/54/RBY_Kanto.png", blue: "5/54/RBY_Kanto.png", yellow: "5/54/RBY_Kanto.png",
  gold: "0/0c/JohtoII.png", silver: "0/0c/JohtoII.png", crystal: "0/0c/JohtoII.png",
  ruby: "3/3f/Hoenn_RS.png", sapphire: "3/3f/Hoenn_RS.png", emerald: "9/9c/HoennIIIE.png",
  firered: "d/d4/FRLG_Kanto.png", leafgreen: "d/d4/FRLG_Kanto.png",
  diamond: "8/88/Sinnoh_DP_artwork.png", pearl: "8/88/Sinnoh_DP_artwork.png", platinum: "7/74/Pt_Sinnoh.png",
  heartgold: "6/64/JohtoMap.png", soulsilver: "6/64/JohtoMap.png",
  black: "b/b4/Unova.png", white: "b/b4/Unova.png",
  black2: "0/01/Unova_B2W2.png", white2: "0/01/Unova_B2W2.png",
};

/** The map for a run: its game's, unless it's a hack set in a region of its own (Unbound). */
function mapFile(gameId: string, hackId?: string): string | undefined {
  if (findHack(hackId)?.region) return undefined;
  return MAPS[gameId];
}

/** The region map URL for a run, for a component: null until loaded, or when there's none. */
export function useRegionMap(gameId: string, hackId?: string): string | null {
  const file = mapFile(gameId, hackId);
  const name = file?.split("/").pop()?.replace(/\.png$/, "");
  return useImageUrl(file && name ? () => cachedImageUrl("maps", name, ARCHIVE + file) : null, name ?? "");
}
