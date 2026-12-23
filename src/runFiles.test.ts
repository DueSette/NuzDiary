// Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addImported, allRunsFileName, readRunFile, runFileName, writeAllRunsFile, writeRunFile } from "./runFiles.ts";
import type { Run } from "./types.ts";

const run: Run = {
  id: "r1", name: "Yellow Nuzlocke", gameId: "yellow", startedOn: "2026-12-23", status: "active", rules: "",
  randomized: ["wild"], defeated: ["brock"], badges: 1, updatedAt: "2026-12-23T10:00:00.000Z",
  encounters: [{ id: "e1", location: "Route 1", species: "Pidgey", outcome: "caught", nickname: "Bird", status: "team", slot: 0 }],
};
const save = { fileName: "yellow.sav", path: "/Users/someone/yellow.sav", modifiedAt: 5, generation: 1, trainerName: "RED", trainerId: 7 };
const known = () => true;
const fileWith = (change: object) => JSON.stringify({ ...JSON.parse(writeRunFile(run)), ...change });

test("a run comes back from its file unchanged", () => {
  assert.deepEqual(readRunFile(writeRunFile(run), known), { runs: [run], skipped: [] });
});

test("where the in-game save is stays on the device", () => {
  const contents = writeRunFile({ ...run, save });
  assert.ok(!contents.includes("/Users/"));
  assert.deepEqual(readRunFile(contents, known).runs[0].save, { fileName: "yellow.sav", generation: 1, trainerName: "RED", trainerId: 7 });
  // Nor is one taken from a file that has it anyway
  assert.equal(readRunFile(fileWith({ run: { ...run, save } }), known).runs[0].save?.path, undefined);
});

test("other files, damaged runs and unknown games are refused", () => {
  assert.throws(() => readRunFile("not json", known), /not a file exported/);
  assert.throws(() => readRunFile('{"version":1,"runs":[]}', known), /not a file exported/);
  assert.throws(() => readRunFile(fileWith({ version: 2 }), known), /newer version/);
  assert.throws(() => readRunFile(fileWith({ run: { ...run, encounters: [{ id: "e1" }] } }), known), /damaged/);
  assert.throws(() => readRunFile(fileWith({ run: { ...run, startedOn: "soon" } }), known), /damaged/);
  assert.throws(() => readRunFile(writeRunFile(run), () => false), /doesn't have/);
});

test("file names leave out what they can't have", () => {
  assert.equal(runFileName({ name: "Black/White: run 2?" }), "Black White run 2.nuzdiary.json");
  assert.equal(runFileName({ name: "../" }), "Run.nuzdiary.json");
});

test("a new run is added; one already here is replaced or copied", () => {
  const other = { ...run, id: "r2" };
  const newId = () => "new";
  assert.deepEqual(addImported([other], run, "replace", newId), { runs: [run, other], id: "r1" });

  const here = { ...run, badges: 0, save };
  const imported = readRunFile(writeRunFile({ ...run, save }), known).runs[0];
  const replaced = addImported([other, here], imported, "replace", newId);
  assert.equal(replaced.runs.length, 2);
  assert.equal(replaced.runs[1].badges, 1);
  assert.equal(replaced.runs[1].save?.path, save.path);

  const both = addImported([here], run, "keep-both", newId);
  assert.deepEqual(both.runs.map((r) => [r.id, r.name]), [["new", "Yellow Nuzlocke (imported)"], ["r1", "Yellow Nuzlocke"]]);
});

test("all runs go in one file; those that can't be used are left out and named", () => {
  const other: Run = { ...run, id: "r2", name: "Future game", gameId: "future", save };
  const contents = writeAllRunsFile([run, other]);
  assert.ok(!contents.includes("/Users/"));
  assert.deepEqual(readRunFile(contents, known).runs.map((r) => r.id), ["r1", "r2"]);
  assert.deepEqual(readRunFile(contents, (r) => r.gameId !== "future"), { runs: [run], skipped: ["Future game"] });
  const file = JSON.parse(contents);
  file.runs[1].encounters = null;
  assert.deepEqual(readRunFile(JSON.stringify(file), known).skipped, ["Future game"]);
  assert.throws(() => readRunFile(writeAllRunsFile([]), known), /damaged/);
  assert.equal(allRunsFileName(new Date(2026, 0, 5)), "NuzDiary runs 2026-01-05.nuzdiary.json");
});

test("keeping the newer replaces only a run that changed later in the file", () => {
  const later = { ...run, badges: 2, updatedAt: "2026-12-24T10:00:00.000Z" };
  assert.equal(addImported([run], later, "newer", () => "new").runs[0].badges, 2);
  assert.equal(addImported([later], run, "newer", () => "new").runs[0].badges, 2);
  const same = [run];
  assert.equal(addImported(same, { ...run }, "newer", () => "new").runs, same);
});
