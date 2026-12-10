// Pokémon Emerald Seaglass (by Nemo622): encounters from its documentation's Pokémon table,
// laid out on vanilla Emerald's story order, and its big battles.
//
// The doc lists, for each species, where it's found ("Wild: 104, Safari Zone S. Fish: 109
// (GR)"), so this turns that around into each area's list. A few entries are vague ("Most Surf
// Locations", "Old Rod fishing"): those use the areas where vanilla Emerald has that Pokémon by
// that method.
//
// The doc has no trainer teams. The battles are vanilla Emerald's, in the same places, with
// Seaglass's teams (species and levels) from Mr. Walkthroughs' walkthrough when its pages have
// been saved (see seaglass-walkthrough.mjs); without them, or for a battle it doesn't cover,
// the team is left empty ("Team unknown").
//
// Run after build-encounters.mjs and build-milestones.mjs (it reads vanilla Emerald's files).
// Writes src/data/encounters/emerald-seaglass.json and src/data/milestones/emerald-seaglass.json.

import { readFileSync, writeFileSync } from "node:fs";
import { makeSpeciesResolver, readSeaglassTable, SEAGLASS_DOC } from "./seaglass-doc.mjs";
import { readWalkthroughTeams, WALKTHROUGH_DIR, WALKTHROUGH_URL } from "./seaglass-walkthrough.mjs";

const ID = "emerald-seaglass";
const SOURCE = "Pokémon Emerald Seaglass Documentation v3.0, by Nemo622";

const table = readSeaglassTable();
if (!table) {
  console.log(`Skipping Emerald Seaglass: no documentation at ${SEAGLASS_DOC}`);
  process.exit(0);
}

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const vanilla = read("src/data/encounters/emerald.json");
const vanillaMilestones = read("src/data/milestones/emerald.json");
const speciesName = makeSpeciesResolver(read("src/data/species.json"));

// ---------- Areas: vanilla Emerald's order, with Seaglass's changes ----------

// New areas, and where they go on the story order (after the area named)
const NEW_AREAS = {
  "seaglass-scuba-safari": { name: "Pacifidlog Scuba Safari", after: "slateport-city" },
  "fallarbor-town": { name: "Fallarbor Town", after: "hoenn-route-113" },
  "fortree-city": { name: "Fortree City", after: "hoenn-route-119" },
  "scorched-slab": { name: "Scorched Slab", after: "hoenn-route-120" },
};
// Pacifidlog is reached from Slateport (by boat, after the Museum), long before Route 131.
// Littleroot is post-game in Emerald (Birch's Johto starter), but Seaglass's has Applin from
// the start.
const MOVED = { "pacifidlog-town": "slateport-city", "littleroot-town": "starter" };

const vanillaOrder = vanilla.areas.map((a) => a.id);
const order = vanillaOrder.filter((id) => !MOVED[id]);
const insertAfter = (id, after) => order.splice(order.indexOf(after) + 1, 0, id);
for (const [id, after] of Object.entries(MOVED)) insertAfter(id, after);
// Scuba Safari after Pacifidlog itself
for (const [id, { after }] of Object.entries(NEW_AREAS)) insertAfter(id, after === "slateport-city" ? "pacifidlog-town" : after);

const areaInfo = new Map(vanilla.areas.map((a) => [a.id, { name: a.name, postGame: !MOVED[a.id] && a.postGame }]));
for (const [id, { name }] of Object.entries(NEW_AREAS)) areaInfo.set(id, { name });

/** The doc's place names → [area id, sub-area]. Sub-areas are whatever follows the place's name. */
const PLACES = [
  [/^Petalburg Woods/, "petalburg-woods"],
  [/^Petalburg/, "petalburg-city"],
  [/^Littleroot/, "littleroot-town"],
  [/^(Rustboro|Rusturf) Tunnel/, "rusturf-tunnel"],
  [/^Rustboro/, "rustboro-city"],
  [/^Dewford/, "dewford-town"],
  [/^Slateport/, "slateport-city"],
  [/^Granite Cave/, "granite-cave"],
  [/^Meteor Falls/, "meteor-falls"],
  [/^Shoal Cave/, "shoal-cave"],
  [/^Seafloor Cavern/, "seafloor-cavern"],
  [/^Cave of Origin/, "cave-of-origin"],
  [/^Victory Road/, "hoenn-victory-road"],
  [/^Sky Pillar/, "sky-pillar"],
  [/^Safari Zone/, "hoenn-safari-zone"],
  [/^Mt\. Pyre/, "mt-pyre"],
  [/^Mirage Tower/, "mirage-tower"],
  [/^Jagged Pass/, "jagged-pass"],
  [/^Fiery Path/, "fiery-path"],
  [/^New Mauville/, "new-mauville"],
  [/^Magma Hideout/, "magma-hideout"],
  [/^Desert Underpass/, "desert-underpass"],
  [/^Artisan Cave/, "artisan-cave"],
  [/^Desert Ruins/, "desert-ruins"],
  [/^Island Cave/, "island-cave"],
  [/^Ancient Tomb/, "ancient-tomb"],
  [/^Faraway Island/, "faraway-island"],
  [/^Navel Rock/, "navel-rock"],
  [/^Birth Island/, "birth-island"],
  [/^Southern Island/, "southern-island"],
  [/^Mossdeep/, "mossdeep-city", /^City\b/],
  [/^Lilycove/, "lilycove-city", /^City\b/],
  [/^Ever Grande/, "ever-grande-city", /^City\b/],
  [/^Pacifidlog/, "pacifidlog-town", /^Town\b/],
  [/^Fortree/, "fortree-city", /^City\b/],
  [/^Scorched Slab/, "scorched-slab"],
  [/^Fallarbor/, "fallarbor-town", /^Town\b/],
];

function place(raw) {
  const name = raw.trim().replace(/^Route\s+/, "");
  if (/^\d+$/.test(name)) return { areaId: `hoenn-route-${name}` };
  for (const [pattern, areaId, dropFromRest] of PLACES) {
    const m = name.match(pattern);
    if (!m) continue;
    let rest = name.slice(m[0].length).trim();
    if (dropFromRest) rest = rest.replace(dropFromRest, "").trim();
    // "All Floors" is the whole place
    const subArea = rest && !/^All Floors$/i.test(rest) ? rest.replace("’", "'") : undefined;
    return { areaId, subArea };
  }
  throw new Error(`${SEAGLASS_DOC}: unknown place "${raw}"`);
}

// ---------- Encounters ----------

const areas = new Map(); // area id → encounters
function add(areaId, encounter) {
  if (!areaInfo.has(areaId)) throw new Error(`No area ${areaId}`);
  const list = areas.get(areaId) ?? [];
  const same = list.find((e) => e.species === encounter.species && e.method === encounter.method && e.subArea === encounter.subArea);
  if (!same) list.push(Object.fromEntries(Object.entries(encounter).filter(([, v]) => v !== undefined)));
  areas.set(areaId, list);
}

/** Where vanilla Emerald has this species by one of these methods (for the doc's "Most …" entries). */
function vanillaPlaces(species, methods, what) {
  const found = vanilla.areas.flatMap((area) =>
    area.encounters.filter((e) => e.species === species && methods.includes(e.method)).map((e) => ({ areaId: area.id, method: e.method })),
  );
  if (found.length === 0) console.warn(`  ${species}: "${what}" matches nowhere in vanilla Emerald`);
  return found;
}

const RODS = { OR: "old-rod", GR: "good-rod", SR: "super-rod" };
const ALL_RODS = Object.values(RODS);
const rodsIn = (text) => text.split("/").map((r) => RODS[r.trim()]).filter(Boolean);

// What the doc's legendary section adds: how to reach them, and their levels
const LEGENDS = {
  Jirachi: { note: "Mossdeep's White Rock, with a Wishing Star" },
  Latias: { note: "Eon Ticket from Mossdeep's Sailor; Latias or Latios at random" },
  Latios: { note: "Eon Ticket from Mossdeep's Sailor; Latias or Latios at random" },
  Mew: { note: "Old Sea Map from Mossdeep's Sailor", level: 30 },
  Lugia: { note: "Mystic Ticket from Mossdeep's Sailor", level: 50 },
  "Ho-Oh": { note: "Mystic Ticket from Mossdeep's Sailor", level: 50 },
  Deoxys: { note: "Aurora Ticket from Mossdeep's Sailor", level: 70 },
  Celebi: { note: "Mossdeep Sailor's quest, by the shrine north of the Weather Institute", level: 40 },
  Mewtwo: { note: "Mossdeep Sailor's quest", level: 80 },
  Raikou: { note: "Mossdeep Sailor's quest; one of the three at random", level: 50 },
  Entei: { note: "Mossdeep Sailor's quest; one of the three at random", level: 50 },
  Suicune: { note: "Mossdeep Sailor's quest; one of the three at random", level: 50 },
  Articuno: { note: "Mossdeep Sailor's quest; one of the three at random", level: 50 },
  Zapdos: { note: "Mossdeep Sailor's quest; one of the three at random", level: 50 },
  Moltres: { note: "Mossdeep Sailor's quest; one of the three at random", level: 50 },
};
const legend = (species) => {
  const info = LEGENDS[species] ?? {};
  return { note: info.note, minLevel: info.level, maxLevel: info.level };
};

/** One table row's location text → encounters added to their areas. */
function addLocations(species, text) {
  // Split into segments ("Wild: …", "Fish: …", "Pacifidlog Scuba Safari"), minding "Mt. Pyre"
  const segments = text
    .replace(/Mt\. /g, "Mt\u0000")
    .split(/\.\s+|\.$|,\s*(?=(?:Wild|Fish|Surf|Rock Smash):)/)
    .map((s) => s.replace(/\u0000/g, ". ").trim())
    .filter(Boolean)
    // Sentences can be lists too: "Most Surf Locations, Old Rod fishing"
    .flatMap((s) => (/^(Wild|Fish|Surf|Rock Smash|Event)[:,]/.test(s) ? [s] : s.split(/,\s*/)));

  for (const segment of segments) {
    const labelled = segment.match(/^(Wild|Fish|Surf|Rock Smash|Event):\s*(.*)$/);
    if (labelled) {
      const [, kind, list] = labelled;
      // "107 (OR/GR) 109(GR)" has no comma between its entries
      const items = list.replace(/\)\s+(?=[^,\s])/g, "), ").split(/,\s*/).map((s) => s.trim()).filter(Boolean);
      if (kind === "Fish") {
        // Rods in brackets cover the places before them too: "132, 133, 134 (SR)"
        let rods = [];
        for (const item of [...items].reverse()) {
          const m = item.match(/^(.*?)\s*\(([A-Z/]+)\)$/);
          if (m) rods = rodsIn(m[2]);
          const placeName = m ? m[1] : item;
          if (/many other Ocean Locations/i.test(placeName)) {
            for (const p of vanillaPlaces(species, rods.length ? rods : ALL_RODS, placeName)) add(p.areaId, { species, method: p.method });
            continue;
          }
          const { areaId, subArea } = place(placeName);
          for (const method of rods.length ? rods : ["fishing"]) add(areaId, { species, method, subArea });
        }
      } else {
        for (const item of items) {
          // "Wild: 102, 114, Surf 127": a method change inside the list
          const surfInline = item.match(/^Surf\s+(.*)$/);
          const method = surfInline ? "surf" : { Wild: "walk", Surf: "surf", "Rock Smash": "rock-smash", Event: "static" }[kind];
          const name = surfInline ? surfInline[1] : item;
          if (name === "Underwater") {
            // Wherever vanilla Emerald has seaweed to dive in
            for (const area of vanilla.areas.filter((a) => a.encounters.some((e) => e.method === "seaweed")))
              add(area.id, { species, method: "seaweed", subArea: "Underwater" });
            continue;
          }
          const { areaId, subArea } = place(name);
          add(areaId, { species, method, subArea, ...(method === "static" ? legend(species) : {}) });
        }
      }
      continue;
    }

    // Sentences rather than lists
    const event = segment.match(/^Event,\s*(.*)$/);
    if (event) {
      const { areaId, subArea } = place(event[1]);
      add(areaId, { species, method: "static", subArea, ...legend(species) });
    } else if (/^Pacifidlog Scuba Safari$/.test(segment)) {
      add("seaglass-scuba-safari", { species, method: "seaweed" });
    } else if (/^Pacifidlog Town$/.test(segment)) {
      add("pacifidlog-town", { species, method: "walk" });
    } else if (/^Most (Pond )?Surf Locations$/.test(segment)) {
      for (const p of vanillaPlaces(species, ["surf"], segment)) add(p.areaId, { species, method: "surf" });
    } else if (/^Old Rod fishing$/i.test(segment)) {
      for (const p of vanillaPlaces(species, ["old-rod"], segment)) add(p.areaId, { species, method: "old-rod" });
    } else if (/^Most Ocean Fishing Locations$/.test(segment)) {
      for (const p of vanillaPlaces(species, ALL_RODS, segment)) add(p.areaId, { species, method: p.method });
    } else if (/^Fish in Most Ponds \((.+)\)$/.test(segment)) {
      const rods = rodsIn(segment.match(/\((.+)\)/)[1]);
      for (const p of vanillaPlaces(species, rods, segment)) add(p.areaId, { species, method: p.method });
    } else if (/^Most Rock Smash Rocks$/.test(segment)) {
      for (const p of vanillaPlaces(species, ["rock-smash"], segment)) add(p.areaId, { species, method: "rock-smash" });
    } else if (/^Story Event$/.test(segment)) {
      // "Kyogre, Groudon, the Regi Trio, and Rayquaza are all encountered in their normal Emerald ways"
      for (const p of vanillaPlaces(species, ["static"], segment)) add(p.areaId, { species, method: "static" });
    } else if (/^Roaming after Elite Four$/.test(segment)) {
      // The legendary section has the details: Southern Island, with the Eon Ticket
      add("southern-island", { species, method: "static", ...legend(species) });
    } else if (/^Weather Institute Event$/.test(segment)) {
      add("hoenn-route-119", { species, method: "gift", note: "Weather Institute" });
    } else if (/^Event from Steven$/.test(segment)) {
      add("mossdeep-city", { species, method: "gift", note: "From Steven" });
    } else if (/^Restore Fossil$/.test(segment)) {
      add("rustboro-city", { species, method: "gift", note: "Restored from a fossil at the Devon Corporation" });
    } else if (/^Evolve /.test(segment)) {
      // Not found anywhere by itself
    } else {
      throw new Error(`${SEAGLASS_DOC}: can't read "${segment}" (${species})`);
    }
  }
}

// The starters aren't in the table: Seaglass keeps Emerald's
for (const e of vanilla.areas.find((a) => a.id === "starter").encounters) add("starter", e);
areaInfo.set("starter", { name: "Starter" });
if (!order.includes("starter")) order.unshift("starter");

for (const row of table) addLocations(speciesName(row.name), row.location);

// The doc's "Easter Egg Pokémon", described in prose below the table
add("littleroot-town", { species: "Applin", method: "walk" });
add("hoenn-route-115", { species: "Tinkatink", method: "gift-egg", note: "Egg from a Team Aqua Grunt" });
add("fallarbor-town", { species: "Pichu", method: "gift", note: "Spiky-eared Pichu, from Professor Elm after registering 50 Pokémon" });

// Within an area: grass and caves first, then water, rods, then everything else
const METHOD_ORDER = ["walk", "rock-smash", "surf", "seaweed", "old-rod", "good-rod", "super-rod", "fishing", "gift", "gift-egg", "static"];
const rank = (method) => (METHOD_ORDER.includes(method) ? METHOD_ORDER.indexOf(method) : METHOD_ORDER.length);
const result = order
  .filter((id) => areas.has(id))
  .map((id) => {
    const { name, postGame } = areaInfo.get(id);
    const encounters = areas.get(id).map((e, i) => [e, i]).sort(([a, i], [b, j]) => rank(a.method) - rank(b.method) || i - j).map(([e]) => e);
    return { id, name, ...(postGame && { postGame }), encounters };
  });

writeFileSync(`src/data/encounters/${ID}.json`, JSON.stringify({ gameId: "emerald", source: SOURCE, areas: result }, null, 2) + "\n");
const count = result.reduce((n, a) => n + a.encounters.length, 0);
console.log(`${ID}.json: ${result.length} areas, ${count} encounters`);

// ---------- Battles: vanilla Emerald's, with Seaglass's teams ----------

// A battle placed after an area Seaglass doesn't have goes after the nearest one before it
const present = new Set(result.map((a) => a.id));
function placeAfter(areaId) {
  if (areaId == null) return null;
  if (present.has(areaId) && !MOVED[areaId]) return areaId;
  for (let i = vanillaOrder.indexOf(areaId) - 1; i >= 0; i--) if (present.has(vanillaOrder[i]) && !MOVED[vanillaOrder[i]]) return vanillaOrder[i];
  return null;
}

// Which walkthrough table is which battle: its part (page) and the trainer's name there
const FROM_WALKTHROUGH = {
  r2: [4, /^Rival May$/], 1: [3, /Roxanne/], 2: [4, /Brawly/], r3: [7, /^Rival May$/], w1: [8, /Wally/],
  3: [8, /Wattson/], mt1: [12, /Tabitha/], mtchimney: [12, /Maxie/], 4: [13, /Flannery/], 5: [15, /Norman/],
  as1: [16, /Shelly/], r4: [16, /^Rival May$/], 6: [17, /Winona/], r5: [19, /^Rival May$/],
  mt2: [20, /Tabitha/], mtmax: [20, /Maxie/], am1: [21, /Matt/], 7: [23, /Liza & Tate/], mtmaxt: [23, /Maxie/],
  as2: [24, /Shelly/], aqarc: [24, /Archie/], 8: [27, /Juan/], w2: [29, /Wally/],
  e1: [30, /Sidney/], e2: [30, /Phoebe/], e3: [30, /Glacia/], e4: [30, /Drake/], c1: [30, /Wallace/],
};
// Battles that differ from vanilla Emerald's in Seaglass, per the walkthrough
const CHANGED = {
  // Maxie fights you himself at Mt. Chimney, right after Tabitha (vanilla Emerald too; the
  // list it comes from leaves him out)
  mtchimney: { after: "mt1", battle: { id: "mtchimney", name: "Maxie", sprites: ["maxie-gen3"], kind: "evil-team", location: "Mt. Chimney" } },
  // At the Space Center it's Maxie alone, not Maxie and Tabitha
  mtmaxt: { battle: { name: "Maxie", sprites: ["maxie-gen3"] } },
  // At the Seafloor Cavern Shelly fights with a grunt
  as2: { battle: { name: "Shelly & Aqua Grunt", sprites: ["shelly-gen3", "aquagrunt-rse"] } },
};

// The rival's starter is the one strong against yours (as in vanilla Emerald)
const STARTER_LINES = { grass: ["Treecko", "Grovyle", "Sceptile"], fire: ["Torchic", "Combusken", "Blaziken"], water: ["Mudkip", "Marshtomp", "Swampert"] };
const COUNTERED = { fire: "grass", water: "fire", grass: "water" }; // rival's starter type → yours
const SPELLING = { Ninetails: "Ninetales", Combuskin: "Combusken" };
const walkName = (raw) => speciesName(SPELLING[raw] ?? raw);
function starterLine(species) {
  for (const [type, line] of Object.entries(STARTER_LINES)) if (line.includes(species)) return { type, stage: line.indexOf(species) };
  return null;
}

/**
 * The walkthrough's team as TeamMembers. A rival's starter is listed either for every case
 * ("Treecko / Torchic / Mudkip") or only for the walkthrough's own run ("Grovyle"): then the
 * rest of that team is only known for that case, and the starter is filled in for the others.
 */
function teamFrom(team, isRival) {
  const members = team.map(({ species, level }) => ({ species: species.map(walkName), level }));
  if (!isRival) return members.map(({ species: [species], level }) => ({ species, level }));
  const single = members.find((m) => m.species.length === 1 && starterLine(m.species[0]));
  const seenAs = single && COUNTERED[starterLine(single.species[0]).type]; // the walkthrough's starter
  return members.flatMap(({ species, level }) => {
    const line = starterLine(species[0]);
    if (!line) return [{ species: species[0], level, ...(seenAs && { ifStarter: seenAs }) }];
    return Object.entries(STARTER_LINES).map(([type, names]) => ({ species: names[line.stage], level, ifStarter: COUNTERED[type] }));
  });
}

const walkthrough = readWalkthroughTeams();
if (!walkthrough) console.log(`  (no walkthrough pages in ${WALKTHROUGH_DIR}: Seaglass battles get no teams)`);
const vanillaById = new Map(vanillaMilestones.milestones.map((m) => [m.id, m]));
const ordered = vanillaMilestones.milestones.flatMap((m) => [
  m,
  ...Object.values(CHANGED).filter((c) => c.after === m.id).map((c) => ({ ...m, nameAs: undefined, spritesAs: undefined, ...c.battle })),
]);
const milestones = ordered.map(({ aceLevel, ...m }) => {
  const battle = { ...m, ...(CHANGED[m.id] && !CHANGED[m.id].after && CHANGED[m.id].battle), afterArea: placeAfter(m.afterArea) };
  let team = [];
  const where = FROM_WALKTHROUGH[m.id];
  const found = where && walkthrough?.find((t) => t.page === where[0] && where[1].test(t.trainer));
  if (found) team = teamFrom(found.team, m.kind === "rival");
  else if (m.id === "r1" && walkthrough) {
    // The walkthrough lists May's starter for each of yours but not its level: Emerald's
    team = vanillaById.get("r1").team.map(({ species, level, ifStarter }) => ({ species, level, ifStarter }));
  } else if (where && walkthrough) console.warn(`  ${m.id} (${m.name}): not found in walkthrough part ${where[0]}`);
  return { ...battle, team, ...(team.length > 0 && { aceLevel: Math.max(...team.map((p) => p.level)) }) };
});
const withTeams = milestones.filter((m) => m.team.length > 0).length;
writeFileSync(
  `src/data/milestones/${ID}.json`,
  JSON.stringify(
    {
      source: `${SOURCE}; teams (species and levels) from ${WALKTHROUGH_URL}`,
      trainerStats: {
        ivs: [0, 31],
        natures: "unknown",
        note: "The walkthrough lists species and levels only, so stats are shown as ranges.",
      },
      milestones: JSON.parse(JSON.stringify(milestones)), // drops the undefined nameAs/spritesAs
    },
    null,
    2,
  ) + "\n",
);
console.log(`${ID} milestones: ${milestones.length} battles, ${withTeams} with teams`);
