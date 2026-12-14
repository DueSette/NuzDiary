// Rules for caught Pokémon: who's alive, the companion, evolving and dying.
// Plain functions that take encounters and return new ones: no React in here,
// which keeps them easy to read and to reuse.

import { pokemonStatus, TEAM_SIZE, type Death, type Encounter } from "./types";

export function caughtPokemon(encounters: Encounter[]): Encounter[] {
  return encounters.filter((e) => e.outcome === "caught");
}

export function deadPokemon(encounters: Encounter[]): Encounter[] {
  return caughtPokemon(encounters).filter((e) => pokemonStatus(e) === "dead");
}

/**
 * The six party slots, in order, with null for an empty one. Party members without a slot
 * (older runs) fill the free ones.
 */
export function partySlots(encounters: Encounter[]): (Encounter | null)[] {
  const slots: (Encounter | null)[] = Array(TEAM_SIZE).fill(null);
  const unplaced: Encounter[] = [];
  for (const pokemon of caughtPokemon(encounters).filter((e) => pokemonStatus(e) === "team")) {
    const slot = pokemon.slot;
    if (slot !== undefined && slot >= 0 && slot < TEAM_SIZE && slots[slot] === null) slots[slot] = pokemon;
    else unplaced.push(pokemon);
  }
  for (const pokemon of unplaced) {
    const free = slots.indexOf(null);
    if (free === -1) break;
    slots[free] = pokemon;
  }
  return slots;
}

export function boxedPokemon(encounters: Encounter[]): Encounter[] {
  return caughtPokemon(encounters).filter((e) => pokemonStatus(e) === "box");
}

/** Puts a Pokémon in a party slot; whoever was there swaps places with it (or goes to the box) */
export function moveToSlot(encounters: Encounter[], pokemonId: string, slot: number): Encounter[] {
  const slots = partySlots(encounters);
  const fromSlot = slots.findIndex((p) => p?.id === pokemonId);
  const occupant = slots[slot];
  if (occupant?.id === pokemonId) return encounters;
  return encounters.map((e) => {
    if (e.id === pokemonId) return { ...e, status: "team", slot, death: undefined };
    if (e.id === occupant?.id) return fromSlot === -1 ? { ...e, status: "box", slot: undefined } : { ...e, slot: fromSlot };
    // Pin every other party member to the slot it's shown in, so slotless ones don't shuffle
    const shownAt = slots.findIndex((p) => p?.id === e.id);
    return shownAt === -1 ? e : { ...e, slot: shownAt };
  });
}

/** Puts a Pokémon in the first free party slot, if there is one */
export function moveToParty(encounters: Encounter[], pokemonId: string): Encounter[] {
  const free = partySlots(encounters).indexOf(null);
  return free === -1 ? encounters : moveToSlot(encounters, pokemonId, free);
}

/** Puts a Pokémon in the box, back among the living if it had died */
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
