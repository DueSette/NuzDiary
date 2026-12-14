// Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { effectiveness, typesIn } from "./typeChart.ts";

test("dual types multiply, immunities win", () => {
  assert.equal(effectiveness("ice", ["dragon", "flying"], 7), 4);
  assert.equal(effectiveness("electric", ["water", "ground"], 7), 0);
  assert.equal(effectiveness("fire", ["fire", "water"], 7), 0.25);
  assert.equal(effectiveness("fighting", ["normal", "ghost"], 7), 0);
});

test("older generations' charts", () => {
  assert.deepEqual([typesIn(1).length, typesIn(3).length, typesIn(6).length], [15, 17, 18]);
  assert.equal(effectiveness("ghost", ["psychic"], 1), 0); // Gen 1's bug
  assert.equal(effectiveness("bug", ["poison"], 1), 2);
  assert.equal(effectiveness("ghost", ["steel"], 4), 0.5);
  assert.equal(effectiveness("ghost", ["steel"], 6), 1);
  assert.equal(effectiveness("dragon", ["fairy"], 6), 0);
});
