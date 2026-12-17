// Places in a game where nothing can be caught: handy for hatching eggs, since a hatched
// Pokémon's met location is where it hatched, and no encounter area gets used up.
// Built from the saves' location lists (saves/locations.ts) minus the game's encounter areas.

import { generationPlaces } from "../saves/locations.ts";
import type { Area } from "./encounterData.ts";

/** Which of a generation's location numbers belong to each game (several games share a list) */
const IN_GAME: Record<string, (id: number) => boolean> = {
  gold: () => true,
  silver: () => true,
  crystal: () => true,
  // Hoenn first, then Kanto and the Sevii Islands (88–195), then Emerald's own places (196–212).
  // 213+ are Inclement Emerald's.
  ruby: (id) => id < 88,
  sapphire: (id) => id < 88,
  emerald: (id) => id < 88 || (id >= 196 && id < 213),
  firered: (id) => id >= 88 && id < 196,
  leafgreen: (id) => id >= 88 && id < 196,
  // Sinnoh up to 125, then Johto and Kanto
  diamond: (id) => id < 126,
  pearl: (id) => id < 126,
  platinum: (id) => id < 126,
  heartgold: (id) => id >= 126,
  soulsilver: (id) => id >= 126,
  // Black 2 and White 2's new places start at 116
  black: (id) => id < 116,
  white: (id) => id < 116,
  black2: () => true,
  white2: () => true,
  // Kalos up to 168, then Hoenn
  x: (id) => id < 170,
  y: (id) => id < 170,
  omegaruby: (id) => id >= 170,
  alphasapphire: (id) => id >= 170,
  // Ultra Sun and Ultra Moon's new places start at 206
  sun: (id) => id < 206,
  moon: (id) => id < 206,
  ultrasun: () => true,
  ultramoon: () => true,
};

const GENERATION: Record<string, number> = Object.fromEntries(
  [
    [2, "gold silver crystal"], [3, "ruby sapphire emerald firered leafgreen"],
    [4, "diamond pearl platinum heartgold soulsilver"], [5, "black white black2 white2"],
    [6, "x y omegaruby alphasapphire"], [7, "sun moon ultrasun ultramoon"],
  ].flatMap(([gen, ids]) => (ids as string).split(" ").map((id) => [id, gen as number])),
);

/** Hacks set in a region of their own, so the base game's places don't apply */
const OWN_REGION = new Set(["unbound"]);

/** Entries that aren't places you can stand in */
const NOT_PLACES = /^(mystery zone|faraway place|secret base|inside of truck|special area|sevii isle \d+|unknown dungeon|pokéwalker|gts|global terminal|pal park|friend safari|hidden grotto|underground)$|entralink/i;

const normalize = (name: string) =>
  name
    .toLowerCase()
    .replace(/\((hoenn|kanto|sinnoh|kalos|underwater)\)/g, "")
    .replace(/[^a-z0-9é ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * The game's places with no encounters, in the games' own order, or null when we don't know
 * the game's places (Gen 1, or a hack with its own region).
 */
export function hatchSpots(baseGameId: string, hackId: string | undefined, areas: Area[]): string[] | null {
  if (hackId && OWN_REGION.has(hackId)) return null;
  const inGame = IN_GAME[baseGameId];
  const generation = GENERATION[baseGameId];
  if (!generation || !inGame) return null;
  const ownExtras = hackId === "inclement-emerald" && generation === 3;

  const withEncounters = areas.filter((a) => a.encounters.length).map((a) => normalize(a.name));
  // Whole words, so "Sea Route 19" and "Olivine Lighthouse" count but Route 10 isn't Route 1
  const hasEncounters = (place: string) => withEncounters.some((area) => ` ${area} `.includes(` ${place} `));

  const seen = new Set<string>();
  const spots: string[] = [];
  for (const [id, name] of generationPlaces(generation)) {
    if (!(inGame(id) || (ownExtras && id >= 213)) || NOT_PLACES.test(name)) continue;
    const place = normalize(name);
    if (seen.has(place) || hasEncounters(place)) continue;
    seen.add(place);
    spots.push(name.replace(/ \((hoenn|kanto|sinnoh|kalos|underwater)\)$/i, ""));
  }
  return spots;
}
