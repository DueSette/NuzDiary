// How well each type hits each other type, by generation. Types are lower case, as in the dex.
//
// The chart is Gen 6's, with the older differences:
// - Gen 1: no Dark, Steel or Fairy; Bug and Poison hit each other super effectively; Ghost doesn't
//   affect Psychic (a bug in the games); Ice is neutral on Fire.
// - Gen 2–5: no Fairy; Steel resists Ghost and Dark.

const ALL_TYPES = [
  "normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground",
  "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy",
] as const;

/** Attacking type → defending type → multiplier, for the pairs that aren't 1 (Gen 6 on) */
const CHART: Record<string, Record<string, number>> = {
  normal: { rock: 0.5, ghost: 0, steel: 0.5 },
  fire: { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
  water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  grass: { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
  ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
  poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
  ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
  flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
  psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug: { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
  rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
  ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
  dragon: { dragon: 2, steel: 0.5, fairy: 0 },
  dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
  steel: { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
  fairy: { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 },
};

/** The types that exist in a generation */
export function typesIn(generation: number): string[] {
  if (generation <= 1) return ALL_TYPES.filter((t) => t !== "dark" && t !== "steel" && t !== "fairy");
  if (generation <= 5) return ALL_TYPES.filter((t) => t !== "fairy");
  return [...ALL_TYPES];
}

/** How much an attack of one type does to one defending type */
function single(attack: string, defend: string, generation: number): number {
  if (generation <= 1) {
    if (attack === "bug" && defend === "poison") return 2;
    if (attack === "poison" && defend === "bug") return 2;
    if (attack === "ghost" && defend === "psychic") return 0;
    if (attack === "ice" && defend === "fire") return 1;
  }
  if (generation <= 5 && defend === "steel" && (attack === "ghost" || attack === "dark")) return 0.5;
  return CHART[attack]?.[defend] ?? 1;
}

/** How much an attack does to a Pokémon of these types: 0, ¼, ½, 1, 2 or 4 */
export function effectiveness(attack: string, defendTypes: string[], generation: number): number {
  return defendTypes.reduce((total, defend) => total * single(attack, defend, generation), 1);
}
