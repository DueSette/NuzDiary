// Rules for moving caught Pokémon between the party, the box and the graveyard.
// Plain functions that take encounters and return new ones: no React in here,
// which keeps them easy to read and to reuse.

import { pokemonStatus, TEAM_SIZE, type Death, type Encounter } from "./types";

export function caughtPokemon(encounters: Encounter[]): Encounter[] {
  return encounters.filter((e) => e.outcome === "caught");
}

/**
 * The party as 6 slots, each holding a Pokémon or `null` when empty.
 * Team members saved without a slot (older files) fill the free slots in order.
 */
export function partySlots(encounters: Encounter[]): (Encounter | null)[] {
  const slots: (Encounter | null)[] = Array(TEAM_SIZE).fill(null);
  const team = caughtPokemon(encounters).filter((e) => pokemonStatus(e) === "team");
  const unplaced: Encounter[] = [];
  for (const pokemon of team) {
    const slot = pokemon.slot;
    if (slot !== undefined && slot >= 0 && slot < TEAM_SIZE && slots[slot] === null) {
      slots[slot] = pokemon;
    } else {
      unplaced.push(pokemon);
    }
  }
  for (const pokemon of unplaced) {
    const free = slots.indexOf(null);
    if (free === -1) break;
    slots[free] = pokemon;
  }
  return slots;
}

/** Pokémon in the box, plus any team member that doesn't fit in the party. */
export function boxedPokemon(encounters: Encounter[]): Encounter[] {
  const inParty = new Set(partySlots(encounters).map((p) => p?.id));
  return caughtPokemon(encounters).filter((e) => pokemonStatus(e) !== "dead" && !inParty.has(e.id));
}

export function deadPokemon(encounters: Encounter[]): Encounter[] {
  return caughtPokemon(encounters).filter((e) => pokemonStatus(e) === "dead");
}

/**
 * Puts a Pokémon into a party slot. Whoever was in that slot either swaps places
 * (if the moved Pokémon came from another slot) or goes to the box.
 */
export function moveToSlot(encounters: Encounter[], pokemonId: string, slot: number): Encounter[] {
  const slots = partySlots(encounters);
  const fromSlot = slots.findIndex((p) => p?.id === pokemonId);
  const occupant = slots[slot];
  if (occupant?.id === pokemonId) return encounters;

  return encounters.map((e) => {
    if (e.id === pokemonId) return { ...e, status: "team", slot, death: undefined };
    if (e.id === occupant?.id) {
      return fromSlot === -1 ? { ...e, status: "box", slot: undefined } : { ...e, slot: fromSlot };
    }
    // Pin every other party member to the slot it is shown in, so older files
    // without slots don't shuffle around after this change.
    const shownAt = slots.findIndex((p) => p?.id === e.id);
    return shownAt === -1 ? e : { ...e, slot: shownAt };
  });
}

/** Moves a Pokémon to the first free party slot. Does nothing if the party is full. */
export function moveToParty(encounters: Encounter[], pokemonId: string): Encounter[] {
  const free = partySlots(encounters).indexOf(null);
  return free === -1 ? encounters : moveToSlot(encounters, pokemonId, free);
}

export function moveToBox(encounters: Encounter[], pokemonId: string): Encounter[] {
  return encounters.map((e) =>
    e.id === pokemonId ? { ...e, status: "box", slot: undefined, death: undefined } : e,
  );
}

export function recordDeath(encounters: Encounter[], pokemonId: string, death: Death): Encounter[] {
  return encounters.map((e) => (e.id === pokemonId ? { ...e, status: "dead", slot: undefined, death } : e));
}
