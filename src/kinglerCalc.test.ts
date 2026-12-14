// Run with `npm test`. The trainer file is a small made-up one in the calc's format.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { SaveData, SavePokemon } from "./saves/types.ts";
import type { Run } from "./types.ts";
import { KINGLER_GAMES, kinglerCalcLink, matchKinglerTrainer, readKinglerTrainers, teamPaste } from "./kinglerCalc.ts";

const FILE = `var CUSTOMSETDEX_RB = {"Geodude":{"Brock | Pewter Gym | Red/Blue ":{"level":12,"moves":["Tackle",]}},
"Onix":{"Brock | Pewter Gym | Red/Blue ":{"level":14}},
"Pidgey":{"Rival 1 | Squirtle | Route 22 | Red/Blue ":{"level":9},"Bug Catcher 1 | Viridian Forest | Red/Blue ":{"level":9}},
"Bulbasaur":{"Rival 1 | Squirtle | Route 22 | Red/Blue ":{"level":8}},
"Charmander":{"Rival 1 | Bulbasaur | Route 22 | Red/Blue ":{"level":8}},
"Gengar":{"Agatha 1 | E4 | Red/Blue (1) ":{"level":56},"Agatha 1 | E4 | Red/Blue (2) ":{"level":60}},
"Golbat":{"Agatha 1 | E4 | Red/Blue (1) ":{"level":56}},
"Gumshoos":{"Captain Ilima | Verdant Cavern | USUM ":{"level":12}},
"Lycanroc-Midnight":{"Olivia | Ula'ula | USUM ":{"level":28}},
"Weedle":{"Bug Catcher 2 | Viridian Forest | Red/Blue ":{"level":9}},
"Caterpie":{"Bug Catcher 2 | Viridian Forest | Red/Blue ":{"level":9}}};`;
const trainers = readKinglerTrainers(FILE);

test("reads the calc's trainers, putting a team's duplicate species back together", () => {
  const agatha = trainers.find((t) => t.name === "Agatha 1 | E4 | Red/Blue");
  assert.deepEqual(agatha?.mons, [{ species: "Gengar", level: 56 }, { species: "Gengar", level: 60 }, { species: "Golbat", level: 56 }]);
  assert.equal(agatha?.id, "Gengar (Agatha 1 | E4 | Red/Blue (1) )");
});

test("finds a trainer by their exact team, telling rivals' starter versions apart", () => {
  assert.equal(matchKinglerTrainer(trainers, { name: "Brock", kind: "gym-leader", species: ["Geodude", "Onix"], levels: [12, 14] })?.id, "Geodude (Brock | Pewter Gym | Red/Blue )");
  assert.equal(matchKinglerTrainer(trainers, { name: "Blue", kind: "rival", species: ["Pidgey", "Bulbasaur"] })?.name, "Rival 1 | Squirtle | Route 22 | Red/Blue");
  assert.equal(matchKinglerTrainer(trainers, { name: "Agatha", species: ["Gengar", "Golbat", "Gengar"] })?.name, "Agatha 1 | E4 | Red/Blue");
});

test("bosses fall back to a shared name and most of the team; route trainers need their exact team", () => {
  // The calc lists a totem without its allies, and forms by their full name
  assert.equal(matchKinglerTrainer(trainers, { name: "Ilima's Trial", kind: "mini-boss", species: ["Gumshoos", "Yungoos"] })?.name, "Captain Ilima | Verdant Cavern | USUM");
  // Sharing a name isn't enough without most of the team
  assert.equal(matchKinglerTrainer(trainers, { name: "Ilima's Trial", kind: "mini-boss", species: ["Smeargle", "Yungoos"] }), undefined);
  assert.equal(matchKinglerTrainer(trainers, { name: "Island Kahuna Olivia", kind: "gym-leader", species: ["Lycanroc"] })?.name, "Olivia | Ula'ula | USUM");
  assert.equal(matchKinglerTrainer(trainers, { name: "Bug Catcher", species: ["Weedle", "Caterpie", "Weedle"] }), undefined);
  assert.equal(matchKinglerTrainer(trainers, { name: "Bug Catcher", species: ["Caterpie", "Weedle"] })?.name, "Bug Catcher 2 | Viridian Forest | Red/Blue");
});

test("the link picks the game and trainer and pastes the run's team in party order", () => {
  const mon = (pid: number, extra: Partial<SavePokemon>): SavePokemon => ({
    speciesId: 1, pid, nickname: "", isNicknamed: false, level: 10, otName: "Red", otId: 1, moves: [], place: { kind: "party" }, ...extra,
  });
  const save: SaveData = {
    generation: 1, trainer: { name: "Red", id: 1 }, badges: [], dexSeen: [], dexCaught: [], boxes: [],
    party: [mon(1, { level: 14, isNicknamed: true, nickname: "Leafy", moves: [33, 45] }), mon(2, { level: 12 })],
  };
  const run: Run = {
    id: "r", name: "Run", gameId: "red", startedOn: "2026-12-01", status: "active", rules: "",
    encounters: [
      { id: "b", location: "Route 3", species: "Nidoran♀", outcome: "caught", status: "team", slot: 1, pid: 2 },
      { id: "a", location: "Pallet Town", species: "Bulbasaur", outcome: "caught", status: "team", slot: 0, pid: 1 },
      { id: "c", location: "Route 1", species: "Rattata", outcome: "caught", status: "box", level: 3 },
      { id: "d", location: "Route 2", species: "Weedle", outcome: "caught", status: "dead" },
      { id: "e", location: "Route 4", species: "Rattata", outcome: "caught", status: "box" },
    ],
  };
  // The party in slot order, then the box; a level the save doesn't give is the trainer's highest
  assert.equal(teamPaste(run, save, 14), "Leafy (Bulbasaur)\nLevel: 14\n- Tackle\n- Growl\n\nNidoran-F\nLevel: 12\n\nRattata\nLevel: 14\n\nRattata 2 (Rattata)\nLevel: 14");
  const link = kinglerCalcLink(run, KINGLER_GAMES.red, trainers, { name: "Brock", species: ["Geodude", "Onix"], levels: [12, 14] }, save);
  const params = new URL(link.url).searchParams;
  assert.equal(params.get("gen"), "1");
  assert.equal(params.get("game"), "1");
  assert.equal(params.get("trainer"), "Geodude (Brock | Pewter Gym | Red/Blue )");
  assert.equal(atob(params.get("import")!), teamPaste(run, save, 14));
  assert.deepEqual([link.found, link.pasted, link.guessedLevels], [true, true, true]); // Rattata's level was a guess
});
