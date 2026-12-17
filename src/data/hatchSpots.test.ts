import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { hatchSpots } from "./hatchSpots.ts";

const areas = (id: string) => JSON.parse(readFileSync(new URL(`./encounters/${id}.json`, import.meta.url), "utf8")).areas;

test("hatching spots are the game's own places with nothing to catch", () => {
  const emerald = hatchSpots("emerald", undefined, areas("emerald"))!;
  assert.ok(emerald.includes("Oldale Town") && emerald.includes("Mauville City"));
  // Has encounters, or is in another game's region
  for (const place of ["Route 101", "Pacifidlog Town", "Pallet Town", "Seaspray Cave"]) assert.ok(!emerald.includes(place), place);

  // "Sea Route 19" is Route 19; Route 10 isn't Route 1
  const firered = hatchSpots("firered", undefined, areas("firered"))!;
  assert.ok(firered.includes("Lavender Town"));
  assert.ok(!firered.includes("Route 19") && !firered.includes("Route 1"));

  // Hacks keep their base game's places, plus their own; a hack with its own region has none
  const inclement = hatchSpots("emerald", "inclement-emerald", areas("inclement-emerald"))!;
  assert.ok(inclement.includes("Fallarbor Town") && !inclement.includes("Verdanturf Glade"));
  assert.equal(hatchSpots("firered", "unbound", areas("unbound")), null);
  assert.equal(hatchSpots("red", undefined, areas("red")), null);
});
