// Builds Pokémon Elite Redux's encounters (src/data/encounters/elite-redux.json) and boss battles
// (src/data/milestones/elite-redux.json, plus .elite.json and .hell.json for its harder teams)
// from the game data in data-source/hacks/elite-redux/ (see elite-redux-data.mjs).
//
// Elite Redux is built on Inclement Emerald, so its maps match Inclement's: the areas and their
// story order are Inclement's (src/data/encounters/inclement-emerald.json, so run this after
// build-inclement.mjs), filled with Elite Redux's own Pokémon.
//
// Levels: the game sets wild Pokémon's levels from your party and trainers' from your level cap
// when the battle starts, so the data has none. Wild Pokémon have no level here, and trainers'
// Pokémon are shown as your level (relativeLevel 0).

import { readFileSync, writeFileSync } from "node:fs";
import { trainerSprites } from "./trainer-sprites.mjs";
import {
  ER_SOURCE, eliteRedux, erSpecies, hasEliteRedux, itemName, mapConstant, memberAbility, moveName,
} from "./elite-redux-data.mjs";

const HACK = "elite-redux";
if (!hasEliteRedux()) {
  console.log("elite-redux: no game data in data-source/hacks/elite-redux/, skipped");
  process.exit(0);
}
const data = eliteRedux();

// ---------- Areas: Inclement's, in its order ----------
const inclement = JSON.parse(readFileSync("src/data/encounters/inclement-emerald.json", "utf8"));
// Not Inclement's legendary chambers and islands: here the chambers belong to their routes
// (MAP_AREAS below), and the islands' Pokémon aren't in the data.
const OWN_PLACES = new Set(["sealed-chamber", "desert-ruins", "island-cave", "ancient-tomb", "terra-cave", "marine-cave", "southern-island", "navel-rock", "birth-island", "faraway-island"]);
inclement.areas = inclement.areas.filter((a) => !OWN_PLACES.has(a.id));
const areas = inclement.areas.map(({ id, name }) => ({ id, name, encounters: [] }));
// Towns with wild Pokémon in Elite Redux but none in Inclement: [id, name, the area it comes after]
const NEW_AREAS = [["oldale-town", "Oldale Town", "route-101"], ["mauville-city", "Mauville City", "route-110"], ["fallarbor-town", "Fallarbor Town", "route-113"]];
for (const [id, name, after] of NEW_AREAS) {
  if (!areas.some((a) => a.id === id)) areas.splice(areas.findIndex((a) => a.id === after) + 1, 0, { id, name, encounters: [] });
}
// Map names that don't start with their area's id (as in build-inclement.mjs)
// The legendaries' chambers count as the route they're entered from.
const MAP_AREAS = { DESERT_RUINS: "route-111", ISLAND_CAVE: "route-105", ANCIENT_TOMB: "route-120", SEALED_CHAMBER: "route-134", SAFARI_ZONE: "safari-zone", MAGMA_HIDEOUT: "team-magma-hideout", AQUA_HIDEOUT: "team-aqua-hideout", UNDERWATER_ROUTE124: "route-124", UNDERWATER_ROUTE126: "route-126", VERDANTURF_MEADOW: "verdanturf-glade", EVERGRANDE_CITY: "ever-grande-city" };
const slug = (name) => name.toLowerCase().replace(/_/g, "-").replace(/route-?(\d+)/, "route-$1");
const areaIds = areas.map((a) => a.id).sort((a, b) => b.length - a.length);
const title = (word) => (/\d/.test(word) ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1).toLowerCase());

/** A map (by position) → [area id, part] ("MAP_GRANITE_CAVE_B1F" → ["granite-cave", "B1F"]), or null */
function areaOf(mapIndex) {
  const name = mapConstant(mapIndex)?.replace(/^MAP_/, "");
  if (!name || /UNUSED/.test(name)) return null;
  const special = Object.keys(MAP_AREAS).find((k) => name.startsWith(k));
  const id = special ? MAP_AREAS[special] : areaIds.find((a) => slug(name) === a || slug(name).startsWith(a + "-"));
  if (!id) return null;
  const rest = special ? name.slice(special.length) : slug(name).slice(id.length);
  const part = rest.replace(/^[-_]/, "").split(/[-_]/).filter(Boolean).map(title).join(" ")
    .replace(/\b(Diancie|Heatran|Steven|Jirachi|Haxorus|Breloom)s\b/, "$1's");
  const chamber = /^(DESERT_RUINS|ISLAND_CAVE|ANCIENT_TOMB|SEALED_CHAMBER)/.test(special ?? "") && special.split("_").map(title).join(" ");
  return [id, special?.startsWith("UNDERWATER") ? undefined : chamber || part || undefined];
}
const areaIndex = (id) => areas.findIndex((a) => a.id === id);

// ---------- Wild Pokémon ----------
const { locations } = data;
const RATES = { land: locations.landRate, water: locations.waterRate, fish: locations.fishRate, honey: locations.honeyRate, rock: locations.rockRate };
const METHODS = { land: "walk", water: "surf", honey: "honey-tree", rock: "rock-smash" };
// Fishing slots: up to rodGrade[0] Old Rod, then Good Rod, then Super Rod
const [OLD_LAST, GOOD_LAST] = locations.rodGrade;
const fishingMethod = (slot) => (slot <= OLD_LAST ? "old-rod" : slot <= GOOD_LAST ? "good-rod" : "super-rod");
// Not wild tables: berry trees growing, and the "hidden" tables (fixed-level legendary trios
// that look unused).
// Berry trees growing, the Battle Frontier, and the post-game Marine and Terra Caves aren't
// story areas.
const SKIPPED_MAPS = /^(MAP_(BATTLE_|TRAINER_HILL|MARINE_CAVE|TERRA_CAVE|SECRET_DUNGEON)|Tree Stage)/;

const unmatched = new Set();
/** Adds a Pokémon to an area, adding up chances of the same species found the same way */
function add(id, part, { species, form, national }, method, rate, extra = {}) {
  const area = areas[areaIndex(id)];
  const note = [form && `${form} form`, !national && "Elite Redux's own Pokémon", extra.note].filter(Boolean).join(", ") || undefined;
  const same = area.encounters.find((e) => e.species === species && e.method === method && e.subArea === part && e.note === note);
  if (same && rate !== undefined) same.rate = Math.min(100, (same.rate ?? 0) + rate);
  else if (!same) area.encounters.push({ species, method, ...(rate !== undefined && { rate }), ...(note && { note }), ...(part && { subArea: part }), ...(extra.level && { minLevel: extra.level, maxLevel: extra.level }) });
}

for (const map of locations.maps) {
  if (SKIPPED_MAPS.test(mapConstant(map.id) ?? "")) continue;
  const place = areaOf(map.id);
  if (!place) {
    unmatched.add(mapConstant(map.id));
    continue;
  }
  const underwater = /UNDERWATER/.test(mapConstant(map.id));
  for (const field of ["land", "water", "fish", "honey", "rock"]) {
    (map[field] ?? []).forEach(([, , index], slot) => {
      if (!index) return;
      const method = underwater ? "seaweed" : field === "fish" ? fishingMethod(slot) : METHODS[field];
      add(place[0], place[1], erSpecies(index), method, RATES[field][slot]);
    });
  }
}

// An area's main map has no part in its name; when the area has other parts, its table gets
// one ("1F" next to floors, otherwise "Main"), as in build-inclement.mjs.
for (const area of areas) {
  const parts = area.encounters.map((e) => e.subArea).filter(Boolean);
  if (!parts.length) continue;
  const main = parts.some((p) => /^B?\d+F\b/.test(p)) ? "1F" : "Main";
  for (const e of area.encounters) e.subArea ??= main;
}

// Gifts ("given") and wild battles set up by a script ("scripted wild": legendaries, Kecleon).
// Scripted Pokémon "given with custom moves" are left out: most are in-battle partners or
// demonstrations at Gyms rather than Pokémon you keep.
const HOW = data.scriptedEncoutersHowT;
data.species.forEach((species, index) => {
  for (const { map, how } of species.SEnc ?? []) {
    const kind = HOW[how];
    if (kind !== "given" && kind !== "scripted wild") continue;
    if (SKIPPED_MAPS.test(mapConstant(map) ?? "")) continue;
    const place = areaOf(map);
    if (!place) {
      unmatched.add(mapConstant(map));
      continue;
    }
    add(place[0], undefined, erSpecies(index), kind === "given" ? "gift" : "static", undefined, { note: kind === "given" ? undefined : place[1] });
  }
});

// The starters: the rivals' teams are named after the Hoenn three, as in Emerald.
const starter = areas.find((a) => a.id === "starter");
starter.encounters = ["Treecko", "Torchic", "Mudkip"].map((species) => ({ species, method: "gift", minLevel: 5, maxLevel: 5 }));

// Inclement's areas stay even with nothing to catch (the Weather Institute): battles come after them
const filled = areas.filter((a) => a.encounters.length || inclement.areas.some((i) => i.id === a.id));
writeFileSync(`src/data/encounters/${HACK}.json`, JSON.stringify({ source: ER_SOURCE, areas: filled }) + "\n");
console.log(`${HACK}.json: ${filled.length} areas, ${filled.reduce((n, a) => n + a.encounters.length, 0)} encounters`
  + (unmatched.size ? `; maps with no area: ${[...unmatched].filter(Boolean).join(", ")}` : ""));

// ---------- Boss battles ----------
const trainers = new Map(data.trainers.map((t) => [t.name, t]));
const NATURES = data.natureT;

/** A team from a trainer's party ("party" is Normal, "insane" Elite, "hell" Hell) */
function team(party) {
  return party.map((p) => {
    const { species, form } = erSpecies(p.spc);
    const member = { species, ...(form && { form }), level: 0, relativeLevel: 0 };
    const item = itemName(p.item);
    if (item) member.item = item;
    member.ability = memberAbility(p);
    member.moves = p.moves.filter(Boolean).map(moveName);
    member.nature = NATURES[p.nature];
    member.ivs = p.ivs.every((iv) => iv === p.ivs[0]) ? p.ivs[0] : p.ivs;
    if (p.evs.some(Boolean)) member.evs = p.evs;
    return member;
  });
}

// Rivals: one trainer per starter, named after yours: "May Route 103 Treecko" is the one you
// meet after picking Treecko (she has Torchic).
const RIVAL_STARTER = { Treecko: "grass", Torchic: "fire", Mudkip: "water" };
function rivalTeam(names, mode) {
  const members = [];
  for (const name of names) {
    const trainer = trainers.get(name);
    const ifStarter = RIVAL_STARTER[name.match(/Treecko|Torchic|Mudkip/)[0]];
    for (const member of team(partyFor(trainer, mode))) members.push({ ...member, ifStarter });
  }
  // A Pokémon all three teams share needs no condition
  const key = (m) => JSON.stringify({ ...m, ifStarter: undefined });
  const shared = (m) => Object.values(RIVAL_STARTER).every((s) => members.some((o) => o.ifStarter === s && key(o) === key(m)));
  const seen = new Set();
  return members.flatMap((m) => {
    if (!shared(m)) return [m];
    if (seen.has(key(m))) return [];
    seen.add(key(m));
    const { ifStarter, ...rest } = m;
    return [rest];
  });
}

/** The party for a mode, falling back to the easier one when the harder one has none */
function partyFor(trainer, mode) {
  const order = { normal: ["party"], elite: ["insane", "party"], hell: ["hell", "insane", "party"] }[mode];
  return trainer[order.find((key) => trainer[key]?.length)] ?? [];
}

// [id, name, kind, location, trainer names (several: a double battle), area, extra]
const rivals = (n, at, area, place) => ["May", "Brendan"].map((who) => [
  `r${n}${who[0].toLowerCase()}`, who, "rival", place, ["Treecko", "Mudkip", "Torchic"].map((s) => `${who} ${at} ${s}`), area,
  { onlyAs: who === "May" ? "brendan" : "may", rival: true },
]);
const BATTLES = [
  ...rivals(1, "Route 103", "route-103", "Route 103"),
  ["1", "Roxanne", "gym-leader", "Rustboro Gym", ["Roxanne 1"], "rustboro-city", { type: "rock" }],
  ...rivals(2, "Rustboro", "rustboro-city", "Rustboro City"),
  ["2", "Brawly", "gym-leader", "Dewford Gym", ["Brawly 1"], "dewford-town", { type: "fighting" }],
  ["g1", "Archie", "evil-team", "Oceanic Museum", ["Archie Slateport"], "slateport-city"],
  ...rivals(3, "Route 110", "route-110", "Route 110"),
  ["w1", "Wally", "rival", "Mauville City", ["Wally Mauville"], "mauville-city"],
  ["3", "Wattson", "gym-leader", "Mauville Gym", ["Wattson 1"], "mauville-city", { type: "electric" }],
  ["g2", "Courtney", "evil-team", "Meteor Falls", ["Courtney Meteor Falls"], "meteor-falls"],
  ["g3", "Courtney", "evil-team", "Sunhollow Ruins", ["Courtney Sunhollow"], "route-111"],
  ["g4", "Tabitha", "evil-team", "Mt. Chimney", ["Tabitha Mt Chimney"], "route-112"],
  ["g5", "Maxie", "evil-team", "Mt. Chimney", ["Maxie Mt Chimney"], "route-112"],
  ["4", "Flannery", "gym-leader", "Lavaridge Gym", ["Flannery 1"], "lavaridge-town", { type: "fire" }],
  ["5", "Norman", "gym-leader", "Petalburg Gym", ["Norman 1"], "mirage-tower", { type: "normal" }],
  ["g6", "Shelly", "evil-team", "Weather Institute", ["Shelly Weather Institute"], "weather-institute"],
  ...rivals(4, "Route 119", "route-119", "Route 119"),
  ["6", "Winona", "gym-leader", "Fortree Gym", ["Winona 1"], "fortree-city", { type: "flying" }],
  ...rivals(5, "Lilycove", "lilycove-city", "Lilycove City"),
  ["g7", "Matt", "evil-team", "Mt. Pyre", ["Matt Mt Pyre"], "mt-pyre"],
  ["g8", "Archie", "evil-team", "Mt. Pyre", ["Archie Mt Pyre"], "mt-pyre"],
  ["g9", "Courtney & Tabitha", "evil-team", "Magma Hideout", ["Courtney Magma Hideout", "Tabitha Magma Hideout"], "team-magma-hideout"],
  ["g10", "Maxie", "evil-team", "Magma Hideout", ["Maxie Magma Hideout"], "team-magma-hideout"],
  ["g11", "Matt", "evil-team", "Aqua Hideout", ["Matt"], "team-aqua-hideout"],
  ["7", "Tate & Liza", "gym-leader", "Mossdeep Gym", ["Tate And Liza 1"], "mossdeep-city", { type: "psychic" }],
  ["g12", "Tabitha", "evil-team", "Space Center", ["Tabitha Mossdeep"], "mossdeep-city"],
  ["g13", "Maxie & Courtney", "evil-team", "Space Center", ["Maxie Mossdeep", "Courtney Mossdeep"], "mossdeep-city"],
  ["g14", "Shelly", "evil-team", "Seafloor Cavern", ["Shelly Seafloor Cavern"], "seafloor-cavern"],
  ["g15", "Archie", "evil-team", "Seafloor Cavern", ["Archie"], "seafloor-cavern"],
  ["8", "Juan & Wallace", "gym-leader", "Sootopolis Gym", ["Juan 1", "Wallace"], "sootopolis-city", { type: "water" }],
  ["w2", "Wally", "rival", "Victory Road", ["Wally Vr 1"], "victory-road"],
  ["e1", "Sidney", "elite-four", "Pokémon League", ["Sidney"], "victory-road", { type: "dark" }],
  ["e2", "Phoebe", "elite-four", "Pokémon League", ["Phoebe"], "victory-road", { type: "ghost" }],
  ["e3", "Glacia", "elite-four", "Pokémon League", ["Glacia"], "victory-road", { type: "ice" }],
  ["e4", "Drake", "elite-four", "Pokémon League", ["Drake"], "victory-road", { type: "dragon" }],
  ["c", "Steven", "champion", "Pokémon League", ["Steven"], "victory-road"],
];

const TRAINER_STATS = {
  ivs: [31, 31],
  natures: "set",
  note: "From Elite Redux's game data (via ForwardFeed's ER-nextdex): each Pokémon's ability, item, moves, nature, IVs and EVs. Levels aren't stored: the game sets them from your level cap, so they're shown as your level. Innate abilities are in the Pokédex.",
};

function milestones(mode) {
  return BATTLES.map(([id, name, kind, location, names, afterArea, extra = {}]) => {
    const missing = names.filter((n) => !trainers.has(n));
    if (missing.length) throw new Error(`elite-redux: no trainer ${missing.join(", ")}`);
    const members = extra.rival ? rivalTeam(names, mode) : names.flatMap((n) => team(partyFor(trainers.get(n), mode)));
    if (areaIndex(afterArea) < 0) throw new Error(`elite-redux: no area ${afterArea}`);
    return { id, name, ...(extra.onlyAs && { onlyAs: extra.onlyAs }), sprites: trainerSprites(name, HACK), kind, location, afterArea, ...(extra.type && { type: extra.type }), aceLevel: 0, team: members };
  });
}

const MODES = { normal: "", elite: ".elite", hell: ".hell" };
for (const [mode, suffix] of Object.entries(MODES)) {
  const list = milestones(mode);
  writeFileSync(`src/data/milestones/${HACK}${suffix}.json`, JSON.stringify({ source: ER_SOURCE, trainerStats: TRAINER_STATS, milestones: list }) + "\n");
  console.log(`${HACK}${suffix}.json: ${list.length} battles`);
}
