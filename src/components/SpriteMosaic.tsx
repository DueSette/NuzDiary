import { findGame } from "../data/games";
import { findHack } from "../data/hacks";
import speciesList from "../data/species.json";
import { Sprite } from "./Sprite";

/** Each region's own Pokémon, as National Pokédex ranges */
const REGION_DEX: Record<string, [number, number]> = {
  Kanto: [1, 151],
  Johto: [152, 251],
  Hoenn: [252, 386],
  Sinnoh: [387, 493],
  Unova: [494, 649],
  Kalos: [650, 721],
  Alola: [722, 809],
};

/** A small random generator from a seed, so a run always gets the same picks */
function seeded(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** `count` species from the run's region, picked the same way every time for the same seed */
export function mosaicSpecies(gameId: string, hackId: string | undefined, seed: string, count: number): string[] {
  const region = findHack(hackId)?.region ?? findGame(gameId)?.region ?? "";
  // A region of its own (Unbound's Borrius): Pokémon from every generation
  const [first, last] = REGION_DEX[region] ?? [1, 809];
  const pool = (speciesList as string[]).slice(first - 1, last);
  const random = seeded(seed);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

/**
 * A run card's backdrop: a grid of Pokémon from its game's region, faded behind the card.
 * (Replaces the region map, which no source would let the app download.)
 */
export function SpriteMosaic({ gameId, hackId, seed, count = 50, size = 40, className }: {
  gameId: string;
  hackId?: string;
  seed: string;
  count?: number;
  size?: number;
  className: string;
}) {
  return (
    <span className={`sprite-mosaic ${className}`} aria-hidden>
      {mosaicSpecies(gameId, hackId, seed, count).map((species) => (
        <Sprite key={species} species={species} size={size} />
      ))}
    </span>
  );
}
