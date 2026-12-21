// Diamond/Pearl's regular trainers and items for the roadmap.
//
// Trainers: the pokediamond decompilation keeps its map events in binary, but its trainer data
// (files/poketool/trainer/trdata.json) is text, and Platinum kept Diamond/Pearl's trainer ids:
// trainer n of Platinum is trainer n of Diamond/Pearl, the same class and name (apart from
// placeholders and a handful of renamed people). So who stands on which map comes from
// Platinum's map files (pokeplatinum/res/field/maps/<map>/events.json), in their order, and each
// trainer's team from Diamond/Pearl's own data, by id. Platinum's decompilation also keeps the
// maps of the gyms it rebuilt ("*_dp_gym*"), used instead of Platinum's.
//
// Bulbapedia's pages (their wikitext, saved in data-source/bulbapedia/dp, see FETCH below) then
// check that: each Diamond/Pearl trainer they list is matched to its id by name and team; a
// trainer of Platinum's maps that no page lists for Diamond/Pearl is dropped (gyms aside, whose
// pages aren't saved, Eterna Gym's but), and one only the pages list (Eterna Gym's, whose old map
// has lost its people, and the grunts fought in story scenes) is added where the page says.
// Only facts (who, which team, where) are taken from Bulbapedia.
//
// Items: the item balls and hidden items of Bulbapedia's item lists, for each version. Gifts,
// rewards, shops and Berry trees aren't items lying on the way, and are left out.
//
// FETCH: the pages are fetched from Bulbapedia's API, one at a time:
//   https://bulbapedia.bulbagarden.net/w/api.php?action=parse&page=<title>&prop=wikitext&format=json&formatversion=2&redirects=1
// and saved as <title with "_" for spaces>.txt (the wikitext only).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { makeSpeciesLookup } from "../decomp-trainers.mjs";

export const games = ["diamond", "pearl"];

const DP = "data-source/decomps/pokediamond/files/poketool/trainer/trdata.json";
const PT = "data-source/decomps/pokeplatinum/";
const WIKI = "data-source/bulbapedia/dp/";

const key = (text) => text.replace(/é/g, "e").toLowerCase().replace(/[^a-z0-9]/g, "");
const titleCase = (constant) =>
  constant.toLowerCase().split("_").filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

// ---------- Trainer names ----------

// Diamond/Pearl's class constants, shown as the other games' area details show them.
const CLASS_NAMES = {
  GALACTIC: "Galactic Grunt", GALACTIC_F: "Galactic Grunt", POKEFAN_M: "Pokéfan", POKEFAN_F: "Pokéfan",
  POKE_KID: "Poké Kid", BELLE__PA: "Belle & Pa", PI: "PI", PKMN_RANGER_M: "Ranger", PKMN_RANGER_F: "Ranger",
  PKMN_BREEDER_M: "Breeder", PKMN_BREEDER_F: "Breeder", SIS_AND_BRO: "Sis and Bro",
};
function className(constant) {
  const c = constant.replace(/^TRAINER_CLASS_/, "");
  if (CLASS_NAMES[c]) return CLASS_NAMES[c];
  return titleCase(c.replace(/_(M|F)$/, "").replace(/_SNOW$/, ""));
}
/** "Youngster Tristan"; "Galactic Grunt" for a grunt named "Grunt" */
function label(cls, name) {
  if (!name || key(name) === key(cls) || key(name.split(" ").pop()) === key(cls.split(" ").pop())) return cls;
  return `${cls} ${name}`;
}
/** Platinum's class constant → Diamond/Pearl's, to check an id is the same person in both */
const sameClass = (dp, pt) =>
  key(dp.replace(/^TRAINER_CLASS_(PKMN_)?/, "").replace(/_(M|F)$/, "").replace(/^GALACTIC$/, "GALACTIC_GRUNT").replace("BELLE__PA", "BELLE_AND_PA")) ===
  key(pt.replace(/^TRAINER_CLASS_/, "").replace(/_(MALE|FEMALE)$/, ""));

// ---------- Places ----------

// Places Diamond/Pearl's roadmap has no area for (Platinum's has Veilstone City), by Platinum's
// location name or Bulbapedia's page: shown with the area the story reaches them from, where the
// roadmap puts their milestones.
const PLACES = {
  VeilstoneCity: ["Veilstone City", "Route 215"],
  SnowpointCity: ["Snowpoint City", "Acuity Lakefront"],
  GalacticHQ: ["Galactic HQ", "Snowpoint Temple"],
  TeamGalacticHQ: ["Galactic HQ", "Snowpoint Temple"],
  GalacticWarehouse: ["Galactic HQ", "Snowpoint Temple"],
  SandgemTown: ["Sandgem Town", "Route 201"],
  FloaromaTown: ["Floaroma Town", "Route 204"],
  FightArea: ["Fight Area", "Route 225"],
  HotelGrandLake: ["Hotel Grand Lake", "Route 213"],
  FullmoonIsland: ["Fullmoon Island", "Canalave City"],
};
const placeOf = (name) => PLACES[name.replace(/[^A-Za-z0-9]/g, "")] ?? name;
/**
 * A gym's place, so its trainers show under a "Gym" heading: "Gym" in its city's own area
 * ("Eterna Gym" would be read as Eterna City itself), else "Veilstone Gym" with the area the
 * city is shown with.
 */
const gymPlace = (city, areas) => {
  const town = city.replace(/ (City|Town)$/, "");
  const area = [placeOf(city.replace(/ /g, ""))].flat().pop();
  return areas.some((a) => key(a.name) === key(city)) ? ["Gym", city] : [`${town} Gym`, area];
};

/** A Bulbapedia page title → the place: "Sinnoh Route 201" → "Route 201", "Victory Road (Sinnoh)" → "Victory Road" */
const pagePlace = (title) => placeOf(title.replace(/^Sinnoh /, "").replace(/\s*\(.*?\)$/, ""));

// ---------- Bulbapedia's wikitext ----------

/** Splits a template's inside on its top-level "|" */
function splitArgs(text) {
  const out = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < text.length; i++) {
    const two = text.slice(i, i + 2);
    if (two === "{{" || two === "[[") {
      depth++;
      current += two;
      i++;
    } else if ((two === "}}" || two === "]]") && depth > 0) {
      depth--;
      current += two;
      i++;
    } else if (text[i] === "|" && depth === 0) {
      out.push(current);
      current = "";
    } else current += text[i];
  }
  out.push(current);
  return out;
}

/** The templates of these names that start a line, in order: { name, positional, named, heads } */
function templates(text, names) {
  const wanted = new Set(names.map((n) => n.toLowerCase()));
  const found = [];
  const heads = [];
  let pos = 0;
  for (const line of text.split("\n")) {
    const head = line.match(/^(=+)\s*(.*?)\s*\1\s*$/);
    if (head) {
      heads.length = head[1].length - 1;
      heads[head[1].length - 2] = head[2];
    }
    const start = line.match(/^\{\{(\w[\w ]*?)[|}]/);
    if (start && wanted.has(start[1].toLowerCase())) {
      let depth = 0;
      let end = pos;
      for (; end < text.length; end++) {
        if (text.startsWith("{{", end)) (depth++, end++);
        else if (text.startsWith("}}", end)) {
          depth--;
          end++;
          if (!depth) break;
        }
      }
      const args = splitArgs(text.slice(pos + 2, end - 1)).slice(1);
      const isNamed = (a) => /^\s*\w+\s*=/.test(a);
      found.push({
        name: start[1].toLowerCase(),
        positional: args.filter((a) => !isNamed(a)),
        named: Object.fromEntries(args.filter(isNamed).map((a) => [a.slice(0, a.indexOf("=")).trim(), a.slice(a.indexOf("=") + 1).trim()])),
        heads: heads.filter(Boolean),
      });
    }
    pos += line.length + 1;
  }
  return found;
}

/** Wikitext → plain text: "[[Lizabeth|Katelyn]]" → "Katelyn", "{{OBP|Rebecca|M07|Jamie}}" → "Jamie", "{{m|Surf}}" → "Surf" */
const plain = (text) =>
  text
    .replace(/\{\{(?:tt|sup\/\w+)\|[^{}]*\}\}/g, "")
    .replace(/\{\{(?:TM|HM)\|(\d+)\|([^{}|]+)\}\}/g, (_, n, move) => `${/HM/.test(_) ? "HM" : "TM"}${n.padStart(2, "0")} ${move}`)
    .replace(/\{\{[^{}]*\|([^{}|]*)\}\}/g, "$1")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/''+/g, "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();

function wikiPages() {
  if (!existsSync(WIKI)) return [];
  return readdirSync(WIKI)
    .filter((f) => f.endsWith(".txt"))
    .sort()
    .map((f) => ({ title: f.replace(/\.txt$/, "").replace(/_/g, " "), text: readFileSync(WIKI + f, "utf8") }));
}

/** Whether a heading path is in a Trainers section's Diamond/Pearl part */
const dpTrainers = (heads) => {
  const at = heads.findIndex((h) => /Trainers/.test(h));
  return at >= 0 && /Diamond and Pearl|Diamond, Pearl/.test(heads.slice(at + 1).join(" "));
};

/**
 * The Diamond/Pearl trainers each page lists (rematches aside), matched to the game's ids by
 * name and team: [{ page, id, part }], part being the list's own heading ("North side").
 */
function wikiTrainers(pages, dp) {
  const signature = (name, mons) => `${key(name)}|${mons.map(([s, l]) => key(s) + l).sort().join(",")}`;
  const ids = new Map();
  for (const t of dp) {
    const s = signature(t.name.replace("{TRNAME}", ""), t.party.map((m) => [m.species.replace(/^SPECIES_/, "").replace(/_F$/, "F").replace(/_M$/, "M"), m.level]));
    ids.set(s, [...(ids.get(s) ?? []), t.index]);
  }
  const used = new Set();
  const found = [];
  for (const page of pages) {
    let rematch = false;
    let part = null;
    let heads = "";
    for (const t of templates(page.text, ["Trainerentry", "Trainerdiv", "Trainerheader", "Trainerfooter"])) {
      if (t.heads.join(">") !== heads) [heads, rematch, part] = [t.heads.join(">"), false, null];
      if (t.name === "trainerdiv") {
        // "{{Trainerdiv|land|Rematch}}" starts the rematches, "{{Trainerdiv|land|North side}}" a part
        if (t.positional.length > 1) {
          rematch = /rematch/i.test(t.positional.join("|"));
          if (!rematch) part = plain(t.positional[1]);
        }
        continue;
      }
      if (t.name !== "trainerentry") {
        rematch = false;
        continue;
      }
      if (rematch || !dpTrainers(t.heads) || (t.named.game && !/DP/.test(t.named.game))) continue;
      // sprite | class | name | prize | count | (dex | species | gender | level | item) per Pokémon
      const [, cls, rawName, , count] = t.positional;
      if (/rematch/i.test(t.positional.join("|"))) continue;
      const mons = [];
      for (let i = 0; i < Number(count); i++) mons.push([t.positional[6 + i * 5].replace(/♀/, "F").replace(/♂/, "M"), Number(t.positional[8 + i * 5])]);
      const name = plain(rawName) || cls.split(" ").pop();
      const id = (ids.get(signature(name, mons)) ?? []).find((i) => !used.has(i));
      if (id === undefined) continue; // (a page listing the same trainers as another: Team Galactic HQ, Galactic Warehouse)
      used.add(id);
      found.push({ page: page.title, id, part });
    }
  }
  return found;
}

/** Bits of a place description that aren't where an item lies on the way */
const NOT_ON_THE_WAY =
  /^(Obtained|Given|Gift|Received|Reward|Dropped|Traded|Exchanged|Bought|Purchased|Upgraded|From )|automatically|Safari Game|\bby (a|an|the|\[\[)|\b(given|received|reward|gift|in exchange|trade|Mart|buy|purchase|prize|shows?|showing|daily|each day|every day)\b|\bfrom (a|an|the|his|her) |\bfrom \[\[|\{\{tc\|/i;

/** An item list's name: "[[Revive]] ×2" → "Revive", "{{TM|09|Bullet Seed}}" → "TM09 Bullet Seed" */
const itemName = (display, sprite) => plain(display ?? sprite.replace(/ (BDSP|DP|Pt)$/, "")).replace(/\s*×\s*\d+$/, "").replace(/\s+\d+$/, "").trim();

// Pages whose items other pages list too: an item one of those has as well isn't listed twice.
const COVERED_BY = { "Hotel Grand Lake": ["Sinnoh Route 213", "Valor Lakefront"], "Team Galactic HQ": ["Galactic Warehouse"] };

/** The items lying in each page's places in this version (D or P): item balls and hidden items */
function wikiItems(pages, version) {
  const all = new Map(pages.map((page) => [page.title, pageItems(page, version)]));
  const maps = [];
  for (const page of pages) {
    const covering = (COVERED_BY[page.title] ?? []).flatMap((title) => all.get(title) ?? []);
    const items = all.get(page.title).filter((item) => !covering.some((other) => other.name === item.name));
    if (items.length) maps.push({ place: pagePlace(page.title), trainers: [], items });
  }
  return maps;
}

function pageItems(page, version) {
  const items = [];
  for (const t of templates(page.text, ["Itemlist"])) {
    if (t.named[version] !== "yes" || !t.heads.some((h) => /Items/.test(h))) continue;
    const name = itemName(t.named.display, t.positional[0]);
    if (!name || /\{\{|\}\}/.test(name)) continue;
    // One list row can be several places: "* Southwest of the entrance ''(hidden)''\n* Northeast…"
    const where = t.positional[1] ?? "";
    const spots = where.includes("\n*") ? where.split("\n").filter((l) => l.startsWith("*")) : [where];
    for (const spot of spots) {
      if (NOT_ON_THE_WAY.test(spot.replace(/^\*\s*/, ""))) continue;
      if (/Berry$/.test(name) && /tree|soil|patch/i.test(spot)) continue; // grown, not lying there
      const hidden = /\(hidden\)/i.test(spot);
      const needs = /requires/i.test(spot) ? [...new Set([...spot.matchAll(/\{\{m\|([^}|]+)\}\}/g)].map((m) => m[1]))] : [];
      items.push({ name, ...(hidden ? { hidden: true } : {}), ...(needs.length ? { note: `Needs ${needs.join(", ")}` } : {}) });
    }
  }
  return items;
}

// ---------- Building ----------

export default function build(areas, gameId) {
  if (!existsSync(DP) || !existsSync(`${PT}res/field/maps`) || !existsSync(`${PT}generated/trainers.txt`)) return null;
  const lookup = makeSpeciesLookup(JSON.parse(readFileSync("src/data/species.json", "utf8")));
  const dp = JSON.parse(readFileSync(DP, "utf8")).trdata;
  const ptIds = new Map(readFileSync(`${PT}generated/trainers.txt`, "utf8").trim().split("\n").map((c, i) => [c, i]));
  const ptClass = (constant) => {
    const file = `${PT}res/trainers/data/${constant.replace(/^TRAINER_/, "").toLowerCase()}.json`;
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).class : null;
  };
  const trainer = (t) => {
    const mons = t.party.map((mon) => [lookup(mon.species)?.name, mon.level]).filter(([s]) => s);
    return mons.length ? { name: label(className(t.class), t.name.replace("{TRNAME}", "").trim()), className: t.class, mons } : null;
  };

  const pages = wikiPages();
  const listed = wikiTrainers(pages, dp);
  const listedIds = new Set(listed.map((l) => l.id));

  const fromMaps = [];
  const placedIds = new Set();
  const dropped = [];
  const dirs = readdirSync(`${PT}res/field/maps`).sort();
  // Platinum keeps Diamond/Pearl's own versions of the gyms it rebuilt ("hearthome_city_dp_gym_*"):
  // those stand in for Platinum's ("hearthome_city_gym_*").
  const rebuilt = [...new Set(dirs.filter((d) => d.includes("_dp_gym")).map((d) => d.replace(/_dp_gym.*$/, "_gym")))];
  for (const dir of dirs) {
    if (!dir.includes("_dp_") && rebuilt.some((r) => dir === r || dir.startsWith(r + "_"))) continue;
    const base = `${PT}res/field/maps/${dir}/`;
    if (!existsSync(base + "events.json")) continue;
    const events = JSON.parse(readFileSync(base + "events.json", "utf8"));
    const header = existsSync(base + "header.json") ? JSON.parse(readFileSync(base + "header.json", "utf8")) : {};
    const trainers = [];
    for (const o of events.object_events ?? []) {
      const constant = o.trainer?.id;
      if (!constant) continue;
      const id = ptIds.get(constant);
      const t = dp[id];
      const pt = ptClass(constant);
      if (!t || !pt || !sameClass(t.class, pt)) continue; // a different person in Platinum
      // Not on any Diamond/Pearl page: Platinum's own (gyms aside: their pages aren't saved)
      if (listed.length && !listedIds.has(id) && !/_gym/.test(dir)) {
        dropped.push(constant);
        continue;
      }
      const shown = trainer(t);
      if (!shown) continue;
      trainers.push(shown);
      placedIds.add(id);
    }
    // "LocationNames_Text_Route201" → "Route201"
    const location = (header.locationName ?? dir).replace(/^LocationNames_Text_/, "");
    // "Oreburgh City" for a gym's map: its trainers go under a "Gym" heading
    const city = /_gym/.test(dir) && location.replace(/(City|Town)$/, " $1");
    fromMaps.push({ place: city ? gymPlace(city, areas) : placeOf(location), trainers, items: [] });
  }

  // The pages' trainers that no map has, where the page puts them
  const added = [];
  for (const { page, id, part } of listed) {
    if (placedIds.has(id)) continue;
    const shown = trainer(dp[id]);
    if (!shown) continue;
    const place = /^(\w+) Gym$/.test(page) ? gymPlace(page.replace(/ Gym$/, " City"), areas) : pagePlace(page);
    added.push({ place: Array.isArray(place) || !part ? place : [part, place], trainers: [shown], items: [] });
    placedIds.add(id);
  }
  if (gameId === games[0] && (dropped.length || added.length)) {
    console.log(`  diamond-pearl: ${added.length} trainers from Bulbapedia added, ${dropped.length} of Platinum's maps dropped (${dropped.join(", ")})`);
  }

  // Eterna Gym's trainers come before the Galactic building's, the rest after the maps' own.
  const gym = added.filter((m) => [m.place].flat()[0] === "Gym");
  const items = wikiItems(pages, gameId === "pearl" ? "P" : "D");
  return [...gym, ...fromMaps, ...added.filter((m) => !gym.includes(m)), ...items];
}
