// Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Run } from "./types.ts";
import { byLastPlayed } from "./runOrder.ts";

const run = (name: string, startedOn: string, lastPlayedAt?: string): Run =>
  ({ id: name, name, gameId: "red", startedOn, lastPlayedAt, status: "active", rules: "", encounters: [] });

test("the run played most recently comes first, then the newest", () => {
  const runs = [
    run("White", "2026-12-12"),
    run("FireRed", "2026-12-12", "2026-12-15T09:00:00.000Z"),
    run("Red", "2026-12-13"),
    run("Inclement", "2026-12-10", "2026-12-14T20:00:00.000Z"),
  ];
  assert.deepEqual([...runs].sort(byLastPlayed).map((r) => r.name), ["FireRed", "Inclement", "Red", "White"]);
});
