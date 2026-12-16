// Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Run } from "./types.ts";
import { byLastPlayed, groupRuns, lastUpdated } from "./runOrder.ts";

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

test("live runs first, then won, then lost and abandoned together, each most recently changed first", () => {
  const at = (name: string, status: Run["status"], updatedAt?: string, lastPlayedAt?: string): Run =>
    ({ ...run(name, "2026-12-01", lastPlayedAt), status, updatedAt });
  const groups = groupRuns([
    at("Lost early", "failed", "2026-12-02T10:00:00.000Z"),
    at("Live old", "active", "2026-12-03T10:00:00.000Z"),
    at("Quit", "abandoned", "2026-12-09T10:00:00.000Z"),
    at("Champion", "won", undefined, "2026-12-05T10:00:00.000Z"),
    at("Live new", "active", "2026-12-10T10:00:00.000Z"),
  ]);
  assert.deepEqual(groups.map((g) => [g.id, g.runs.map((r) => r.name)]), [
    ["live", ["Live new", "Live old"]],
    ["won", ["Champion"]],
    ["lost", ["Quit", "Lost early"]],
  ]);
  // Older runs: the last sync, then when it was last opened, then the start date
  assert.equal(lastUpdated(run("Old", "2026-11-01")), "2026-11-01");
});
