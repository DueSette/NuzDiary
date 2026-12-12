import { test } from "node:test";
import assert from "node:assert/strict";
import { locationName } from "./locations.ts";

const name = (generation: 2 | 3 | 4 | 5 | 6 | 7, id: number, version?: string) => locationName({ generation, version }, id);

test("each generation's met locations, as Bulbapedia numbers them", () => {
  assert.equal(name(2, 1), "New Bark Town");
  assert.equal(name(2, 95), "Fast Ship");
  assert.equal(name(2, 126), "In-game trade");
  assert.equal(name(3, 16), "Route 101");
  assert.equal(name(4, 16), "Route 201");
  assert.equal(name(4, 54), "Victory Road (Sinnoh)");
  assert.equal(name(4, 149), "Route 1"); // HeartGold and SoulSilver's Kanto
  assert.equal(name(4, 234), "Cliff Edge Gate");
  assert.equal(name(4, 2001), "Link trade");
  assert.equal(name(4, 3060), "Event");
  assert.equal(name(5, 4), "Nuvema Town");
  assert.equal(name(5, 153), "Pledge Grove");
  assert.equal(name(5, 36, "black-white"), "Cold Storage");
  assert.equal(name(5, 36, "black2-white2"), "PWT");
  assert.equal(name(6, 8), "Route 1");
  assert.equal(name(6, 9), "Route 1 (Vaniville Pathway)");
  assert.equal(name(6, 204), "Route 101");
  assert.equal(name(6, 30001), "Link trade");
  assert.equal(name(7, 6), "Route 1");
  assert.equal(name(7, 49), "Verdant Cavern (Totem's Den)");
  assert.equal(name(7, 195), "Akala Island");
  assert.equal(name(7, 110, "sun-moon"), "Secluded Shore");
  assert.equal(name(7, 110, "ultrasun-ultramoon"), "Ula'ula Beach");
  assert.equal(name(1, 1), undefined);
  assert.equal(name(4, 0), undefined);
  assert.equal(name(6, 80), undefined);
});
