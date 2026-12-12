// A Pokémon's level from its experience points, for saves that don't store it (boxed Pokémon from
// Gen 3 on). The six growth curves are the games' own formulas (Bulbapedia, "Experience").

import { GROWTH_RATES } from "./growthRates.ts";

function experienceFor(rate: number, n: number): number {
  const cube = n ** 3;
  switch (rate) {
    case 1: return Math.floor((5 * cube) / 4); // slow
    case 2: return cube; // medium fast
    case 3: return Math.floor((4 * cube) / 5); // fast
    case 4: return Math.floor((6 * cube) / 5) - 15 * n * n + 100 * n - 140; // medium slow
    case 5: // erratic
      if (n <= 50) return Math.floor((cube * (100 - n)) / 50);
      if (n <= 68) return Math.floor((cube * (150 - n)) / 100);
      if (n <= 98) return Math.floor((cube * Math.floor((1911 - 10 * n) / 3)) / 500);
      return Math.floor((cube * (160 - n)) / 100);
    case 6: // fluctuating
      if (n <= 15) return Math.floor((cube * (Math.floor((n + 1) / 3) + 24)) / 50);
      if (n <= 36) return Math.floor((cube * (n + 14)) / 50);
      return Math.floor((cube * (Math.floor(n / 2) + 32)) / 50);
    default: return cube;
  }
}

export function levelFromExperience(speciesId: number, experience: number): number {
  const rate = Number(GROWTH_RATES[speciesId - 1] ?? 2);
  let level = 1;
  // Level 1 needs 0 experience; medium slow's formula gives a negative number there.
  while (level < 100 && experience >= experienceFor(rate, level + 1)) level++;
  return level;
}

/** For tests: the experience a Pokémon has on reaching a level */
export const experienceAtLevel = (speciesId: number, level: number) =>
  level <= 1 ? 0 : experienceFor(Number(GROWTH_RATES[speciesId - 1] ?? 2), level);
