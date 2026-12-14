// Saves store moves as numbers (PokéAPI's ids match the games' up to Gen 7). Builds the number →
// English name table used when NuzDiary writes a team out for a damage calculator (calcs.ts).
import { writeFileSync } from "node:fs";
import { readCsv } from "./pokeapi-csv.mjs";

const LAST_GEN7_MOVE = 742; // Double Iron Bash
const english = new Map(
  readCsv("data-source/pokeapi/move_names.csv")
    .filter((row) => row.local_language_id === "9")
    .map((row) => [Number(row.move_id), row.name]),
);
const names = Array.from({ length: LAST_GEN7_MOVE }, (_, i) => english.get(i + 1));
if (names.some((name) => !name)) throw new Error("A move has no English name");
writeFileSync("src/data/moveNames.json", JSON.stringify(names) + "\n");
console.log(`Names for ${names.length} moves`);
