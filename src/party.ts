// Rules for caught Pokémon: who's alive, the companion, evolving and dying.
// Plain functions that take encounters and return new ones: no React in here,
// which keeps them easy to read and to reuse.

import { pokemonStatus, type Death, type Encounter } from "./types";

export function caughtPokemon(encounters: Encounter[]): Encounter[] {
  return encounters.filter((e) => e.outcome === "caught");
}

export function deadPokemon(encounters: Encounter[]): Encounter[] {
  return caughtPokemon(encounters).filter((e) => pokemonStatus(e) === "dead");
}

/** Puts a Pokémon back among the living (older runs also had a party; it's no longer shown). */
export function moveToBox(encounters: Encounter[], pokemonId: string): Encounter[] {
  return encounters.map((e) =>
    e.id === pokemonId ? { ...e, status: "box", slot: undefined, death: undefined } : e,
  );
}

export function recordDeath(encounters: Encounter[], pokemonId: string, death: Death): Encounter[] {
  return encounters.map((e) => (e.id === pokemonId ? { ...e, status: "dead", slot: undefined, death } : e));
}

/** Evolves a caught Pokémon: it becomes `species`, and remembers what it was. */
export function evolve(encounters: Encounter[], pokemonId: string, species: string): Encounter[] {
  return encounters.map((e) =>
    e.id === pokemonId && e.species !== species ? { ...e, species, evolvedFrom: [...(e.evolvedFrom ?? []), e.species] } : e,
  );
}

/** Brings a dead Pokémon back (undoing a mistake): it returns to the box. */
export const revive = moveToBox;

export function alivePokemon(encounters: Encounter[]): Encounter[] {
  return caughtPokemon(encounters).filter((e) => pokemonStatus(e) !== "dead");
}

/**
 * The run's companion: the chosen one (even if it has since died, so its death shows), else
 * the first Pokémon caught that's still alive, else the first one caught (fainted).
 * Undefined before anything's been caught.
 */
export function companionOf(encounters: Encounter[], companionId: string | undefined): Encounter | undefined {
  const caught = caughtPokemon(encounters);
  return caught.find((e) => e.id === companionId) ?? alivePokemon(encounters)[0] ?? caught[0];
}
