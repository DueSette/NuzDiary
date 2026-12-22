// Builds encounter data for Drayano's ROM hacks from their official documentation, and for
// Platinum Kaizo from its community docs (see platinum-kaizo-docs.mjs).
//
//   npm run data:download   # also fetches the docs into data-source/hacks (git-ignored)
//   npm run data:build      # also writes src/data/encounters/<hack>.json
//
// Each hack's docs use their own text layout, so each has its own small parser. They all
// produce the same "raw entries", which are then merged into areas the same way.
// Areas keep the docs' order, which follows the story, and the docs' split into areas
// ("Mt. Coronet (2F)"), except seasonal variants, which merge into one area.
// Every species name is checked against src/data/species.json; anything else is reported.

import { readFileSync, writeFileSync } from "node:fs";
import { hasKaizoDocs, KAIZO_SHEET, readKaizoEncounters } from "./platinum-kaizo-docs.mjs";

const SRC = "data-source/hacks/";
const OUT = "src/data/encounters/";

// ---------- Species lookup ----------
const SPECIES = JSON.parse(readFileSync("src/data/species.json", "utf8"));
const normalize = (name) => name.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").trim();
const speciesByKey = new Map(SPECIES.map((s) => [normalize(s), s]));
const unknownNames = new Map(); // hack → Set of names that didn't match

// Spellings the docs use that differ from the species list.
const ALIASES = { "nidoran m": "Nidoran♂", "nidoran f": "Nidoran♀" };

/** Finds the species for a name from the docs, e.g. "Basculin-Red Striped" → Basculin. */
function resolveSpecies(hackId, raw) {
  const name = raw.replace(/\*/g, "").trim();
  if (ALIASES[normalize(name)]) return { species: ALIASES[normalize(name)] };
  // A gender sign on a species that doesn't have it in its name: "Jellicent♂"
  const gendered = name.match(/^(.+?)([♂♀])$/);
  if (gendered && speciesByKey.has(normalize(gendered[1]))) {
    return { species: speciesByKey.get(normalize(gendered[1])), form: gendered[2] === "♂" ? "Male" : "Female" };
  }
  const exact = speciesByKey.get(normalize(name));
  if (exact) return { species: exact };
  // A form after a dash or in brackets: "Basculin-Red Striped", "Wormadam (Sandy)"
  const match = name.match(/^(.+?)(?:-| \()(.+?)\)?$/);
  if (match && speciesByKey.has(normalize(match[1]))) {
    return { species: speciesByKey.get(normalize(match[1])), form: match[2] };
  }
  if (name) (unknownNames.get(hackId) ?? unknownNames.set(hackId, new Set()).get(hackId)).add(name);
  return null;
}

/**
 * One line of encounter data before merging.
 * @typedef {{ area: string, sub?: string, species: string, method: string, note?: string,
 *   minLevel?: number, maxLevel?: number, rate?: number, times?: string[], versions?: string[] }} RawEntry
 */

const ALL_TIMES = ["Morning", "Day", "Night"];

const SEASON = /^(Spring|Summer|Autumn|Winter)\b/;

// Places Drayano deliberately split into separate Nuzlocke areas (see the Redux docs).
const SEPARATE_AREAS = ["Virbank Complex"];

/**
 * Splits a docs heading like "Mt. Coronet ~ 2F" into the area ("Mt. Coronet") and the part of
 * it ("2F"). Floors and sections are one Nuzlocke area: one encounter for the whole place.
 * The part is kept as `subArea` so the player can see where each Pokémon is found.
 * Seasons ("Route 20 - Spring") are a condition, not a place, so they become a note.
 */
function areaName(heading, separator) {
  const index = heading.indexOf(separator);
  if (index === -1) return { area: heading.trim() };
  const base = heading.slice(0, index).trim();
  const sub = heading.slice(index + separator.length).trim();
  if (SEPARATE_AREAS.includes(base)) return { area: `${base} (${sub})` };
  if (SEASON.test(sub)) return { area: base, season: sub };
  if (sub === "All Areas" || sub === "Both Floors") return { area: base };
  return { area: base, sub };
}

// ---------- Renegade Platinum ----------
function parseRenegadePlatinum(text) {
  const entries = [];
  const lines = text.split(/\r?\n/);
  const ROD_LEVELS = { "Old Rod": 10, "Good Rod": 25, "Super Rod": 50 }; // fixed, per the docs
  const METHODS = {
    Morning: "walk", Day: "walk", Night: "walk", "Poké Radar": "walk",
    Surf: "surf", "Old Rod": "old-rod", "Good Rod": "good-rod", "Super Rod": "super-rod", "Honey Tree": "honey-tree",
  };
  let current = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (lines[i + 1]?.startsWith("Levels:")) {
      // "Levels: 4 - 5 (Walking), 20 - 40 (Surf), 12 (Honey Tree)"; no tag means walking.
      const levels = {};
      for (const [, min, max, kind] of lines[i + 1].matchAll(/(\d+)(?: - (\d+))?(?: \(([^)]+)\))?/g)) {
        levels[kind ?? "Walking"] = [Number(min), Number(max ?? min)];
      }
      current = { ...areaName(line.trim(), " ~ "), levels };
      continue;
    }
    const row = line.match(/^(Morning|Day|Night|Poké Radar|Surf|Old Rod|Good Rod|Super Rod|Honey Tree)\s{2,}(.+)$/);
    if (!row || !current) continue;
    const [, label, list] = row;
    const method = METHODS[label];
    const levelKind = { surf: "Surf", walk: "Walking", "honey-tree": "Honey Tree" }[method];
    const [minLevel, maxLevel] =
      (ROD_LEVELS[label] ? current.levels["All Rods"] ?? [ROD_LEVELS[label], ROD_LEVELS[label]] : current.levels[levelKind]) ??
      [];
    for (const token of list.split(/,\s*/)) {
      const m = token.match(/^(.+?)\s*\((\d+)%\)$/);
      const resolved = m && resolveSpecies("renegade-platinum", m[1]);
      if (!resolved) continue;
      entries.push({
        area: current.area, sub: current.sub, species: resolved.species, method, minLevel, maxLevel,
        rate: Number(m[2]),
        note: [resolved.form, label === "Poké Radar" ? "Poké Radar" : undefined].filter(Boolean).join(", "),
        times: ALL_TIMES.includes(label) ? [label] : undefined,
      });
    }
  }
  return entries;
}

// ---------- Platinum Kaizo ----------
// The docs' place names, where they aren't the area's: "Route 204 South" is the south part of
// Route 204. A place listed more than once (Great Marsh's six areas, Old Chateau's rooms) is
// one area, its parts numbered in the docs' order.
const KAIZO_PLACES = [
  [/^Oreburgh Gate (1F|B1F)$/, "Oreburgh Gate", "$1"],
  [/^Route (204|205) (South|North)$/, "Route $1", "$2"],
  [/^Route 211 West$/, "Route 211", "West"],
  [/^Route 211$/, "Route 211", "East"],
  [/^Mt\.? Coronet (\w+)$/i, "Mt. Coronet", (m) => m[1].toUpperCase()],
  [/^Mt\.? Coronet$/, "Mt. Coronet"],
  [/^Lost Tower (\w+)$/, "Lost Tower", "$1"],
  [/^Distortion World (Area \d)$/, "Distortion World", "$1"],
  [/^Floroma Meadow$/, "Floaroma Meadow"],
  [/^Amity Square$/, "Hearthome City", "Amity Square"],
  [/^Restaurant$/, "Route 212", "Restaurant"],
  [/^Verity Lakefront$/, "Lake Verity", "Lakefront"],
];
const KAIZO_METHODS = {
  Grass: "walk", Day: "walk", Night: "walk", Swarm: "walk",
  Surf: "surf", "Old Rod": "old-rod", "Good Rod": "good-rod", "Super Rod": "super-rod",
};
// Gifts, eggs and Pokémon met once, from the docs' "Non-Wild Encounters" and "Universal
// Encounters" tabs (laid out for reading, so written out here): [area, species, method, level, note]
const KAIZO_OTHERS = [
  ["Jubilife City", ["Skitty", "Glameow", "Meowth"], "gift", 5, "Pokétch Co.: one of them"],
  ["Hearthome City", ["Eevee"], "gift", 20],
  ["Canalave City", ["Lunatone", "Solrock"], "gift", 40, "Canalave Library: one of them"],
  ["Valor Lakefront", ["Magikarp"], "gift", 25, "Lake Valor"],
  ["Eterna City", ["Happiny"], "gift-egg", 1, "From Cynthia"],
  ["Solaceon Town", ["Growlithe", "Girafarig", "Mareep", "Miltank", "Spoink", "Ponyta", "Mankey", "Torchic"], "gift-egg", 1, "Day Care farm: one of them, after Commander Jupiter"],
  ["Valor Lakefront", ["Krabby", "Corphish", "Cherubi", "Exeggcute", "Shuckle", "Feebas"], "gift-egg", 1, "Restaurant, in the daytime: one of them"],
  ["Route 212", ["Smoochum", "Tyrogue", "Bagon", "Larvitar", "Cleffa"], "gift-egg", 1, "Pokémon Mansion: one of them, after Cyrus at Celestic Town"],
  ["Iron Island", ["Riolu"], "gift-egg", 1, "From Riley, after Neptune & Triton"],
  ["Veilstone City", ["Cacnea", "Gulpin", "Zigzagoon", "Drowzee", "Poochyena"], "gift-egg", 1, "Galactic HQ: one of them"],
  ["Valley Windworks", ["Drifloon"], "static", 15, "After Byron"],
  ["Route 209", ["Spiritomb"], "static", 25, "Odd Keystone, then talk to the Underground Man"],
  ["Old Chateau", ["Rotom"], "static", 30, "Needs Strength, at night"],
  ["Lake Verity", ["Mesprit"], "static", 50, "Verity Cavern, after Cyrus #4"],
  ["Lake Valor", ["Azelf"], "static", 50, "Valor Cavern, after Cyrus #4"],
  ["Lake Acuity", ["Uxie"], "static", 50, "Acuity Cavern, after Cyrus #4"],
  ["Route 228", ["Regirock"], "static", 75, "Rock Peak Ruins, after Cyrus #4"],
  ["Route 217", ["Regice"], "static", 75, "Iceberg Ruins, after Cyrus #4"],
  ["Iron Island", ["Registeel"], "static", 75, "Iron Ruins, after Cyrus #4"],
];

function parsePlatinumKaizo() {
  const places = readKaizoEncounters();
  const count = new Map();
  for (const p of places) count.set(p.name, (count.get(p.name) ?? 0) + 1);
  const seen = new Map();
  const entries = [];
  for (const place of places) {
    let area = place.name, sub;
    const rule = KAIZO_PLACES.find(([re]) => re.test(place.name));
    if (rule) {
      const m = place.name.match(rule[0]);
      area = place.name.replace(rule[0], rule[1]);
      sub = typeof rule[2] === "function" ? rule[2](m) : rule[2] && place.name.replace(rule[0], rule[2]);
    } else if (count.get(place.name) > 1) {
      const n = (seen.get(place.name) ?? 0) + 1;
      seen.set(place.name, n);
      sub = `Area ${n}`;
    }
    for (const slot of place.slots) {
      const method = KAIZO_METHODS[slot.section];
      const resolved = method && resolveSpecies("platinum-kaizo", slot.species);
      if (!resolved) continue;
      entries.push({
        area, sub, species: resolved.species, method, minLevel: slot.minLevel, maxLevel: slot.maxLevel, rate: slot.rate,
        note: [resolved.form, slot.section === "Swarm" ? "Swarm" : undefined].filter(Boolean).join(", "),
        times: slot.section === "Day" ? ["Morning", "Day"] : slot.section === "Night" ? ["Night"] : undefined,
      });
    }
  }
  // Places with no wild Pokémon go where the story reaches them.
  const AFTER = { "Veilstone City": "Route 215" };
  for (const [area, species, method, level, note] of KAIZO_OTHERS) {
    const own = species.map((s) => ({ area, species: s, method, minLevel: level, maxLevel: level, note }));
    const at = entries.some((e) => e.area === area) ? -1 : entries.findLastIndex((e) => e.area === AFTER[area]);
    if (at >= 0) entries.splice(at + 1, 0, ...own);
    else entries.push(...own);
  }
  // The docs list the Battle Zone before Route 222, but no trainer split goes there: it's after
  // the League, as in Platinum.
  const POST_GAME = ["Route 225", "Route 226", "Route 227", "Route 228", "Route 229", "Route 230", "Resort Area", "Stark Mountain"];
  const postGame = entries.filter((e) => POST_GAME.includes(e.area));
  const story = entries.filter((e) => !POST_GAME.includes(e.area));
  story.splice(story.findLastIndex((e) => e.area === "Route 224") + 1, 0, ...postGame);
  return story;
}

// ---------- Sacred Gold / Storm Silver ----------
function parseSacredGoldStormSilver(text) {
  const entries = [];
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === "Encounters");
  let current = null;
  let header = null;
  let buffer = "";

  function flush() {
    if (!current || !header || !buffer.trim()) return;
    const [kind, ...rest] = header.replace(/\*/g, "").split(",").map((s) => s.trim());
    const qualifier = rest.join(", ");
    const timeLabel = ALL_TIMES.includes(kind) ? kind : qualifier;
    const times = timeLabel ? ALL_TIMES.filter((t) => timeLabel.includes(t)) : undefined;
    const isWalking = ["Grass", "Cave", "Building", "Swarm", "Meridian Sound", "Pastoral Sound", ...ALL_TIMES].includes(kind);
    const method =
      { Surf: "surf", "Old Rod": "old-rod", "Good Rod": "good-rod", "Super Rod": "super-rod", "Rock Smash": "rock-smash" }[kind] ??
      "walk";
    const note = ["Swarm", "Meridian Sound", "Pastoral Sound"].includes(kind) ? kind : undefined;

    // "Arcanine, Alakazam (SG) / Gengar, Ninetales (SS)": a version tag at the end of a
    // group applies to the whole group.
    for (const group of buffer.split(/\s\/\s/)) {
      const groupTag = group.trim().match(/[[(](SG|SS)[\])]$/)?.[1];
      for (const token of group.split(/,\s*/)) {
        const m = token.trim().match(/^(.+?)\s*(?:\((\d+)%\))?\s*(?:[[(](SG|SS|SG\/SS)[\])])?$/);
        if (!m) continue;
        const resolved = resolveSpecies("sgss", m[1]);
        if (!resolved) continue;
        const tag = m[3] ?? groupTag;
        const versions = tag === "SG" ? ["sacred-gold"] : tag === "SS" ? ["storm-silver"] : undefined;
        const levels = isWalking || !current.hasWalking ? current.levels : {};
        for (const version of versions ?? ["sacred-gold", "storm-silver"]) {
          const [minLevel, maxLevel] = levels[version] ?? [];
          entries.push({
            area: current.area, sub: current.sub, species: resolved.species, method,
            minLevel, maxLevel, rate: m[2] ? Number(m[2]) : undefined,
            note: [resolved.form, note].filter(Boolean).join(", "), times, versions: [version],
          });
        }
      }
    }
    buffer = "";
  }

  for (let i = start + 2; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^(Sacred Gold |Storm Silver )?Wild Levels:/.test(lines[i + 1] ?? "")) {
      flush();
      // "Dark Cave [ Violet Side ]" → "Dark Cave (Violet Side)"
      current = { ...areaName(line.replace(/\s*\[\s*(.+?)\s*\]$/, " ~ $1"), " ~ "), levels: {}, hasWalking: false };
      header = null;
      // Read the "Wild Levels" line(s), one per version when they differ.
      while (/Wild Levels:/.test(lines[i + 1] ?? "")) {
        i++;
        const lv = lines[i].match(/(\d+)\s*[–-]\s*(\d+)/);
        const range = lv ? [Number(lv[1]), Number(lv[2])] : undefined;
        if (lines[i].startsWith("Sacred Gold")) current.levels["sacred-gold"] = range;
        else if (lines[i].startsWith("Storm Silver")) current.levels["storm-silver"] = range;
        else current.levels = { "sacred-gold": range, "storm-silver": range };
      }
      // Does this area have walking encounters? (Water routes use their levels for Surf instead.)
      for (let j = i + 1; j < lines.length && !/Wild Levels:/.test(lines[j + 1] ?? ""); j++) {
        if (/^(Grass|Cave|Building|Morning|Day|Night)\b.*:$/.test(lines[j].trim())) current.hasWalking = true;
      }
      continue;
    }
    if (/^[A-Z][A-Za-z ,/*]+:$/.test(line) && !line.includes("%")) {
      flush();
      header = line.slice(0, -1);
      continue;
    }
    if (line === "") {
      flush();
      header = null;
      continue;
    }
    if (header) buffer += " " + line;
  }
  flush();
  return entries;
}

// ---------- Blaze Black 2 / Volt White 2 Redux ----------
function bbvw2Method(header) {
  const [kind, qualifier = "", ...where] = header.split(",").map((s) => s.trim());
  const q = qualifier.toLowerCase();
  let method = "walk";
  if (kind === "Surf") method = q.includes("dark") ? "surf-spots" : "surf";
  else if (kind === "Fish") method = q.includes("dark") ? "super-rod-spots" : "super-rod";
  else if (kind === "Grass" && q.includes("doubles")) method = "dark-grass";
  else if (kind === "Grass" && q.includes("shaking")) method = "grass-spots";
  else if (kind === "Cave" && q.includes("dust")) method = "cave-spots";
  else if (kind === "Bridge") method = "bridge-spots";
  else if (kind === "Special Event" || q.includes("event")) method = "static";
  else if (kind === "Special Gifts") method = "gift";
  const extra = [
    !["normal", "doubles", "shaking spots", "dark spot", "dark spots", "dust cloud", "event encounter", ""].includes(q)
      ? qualifier
      : "",
    ...where,
    !["Grass", "Surf", "Fish", "Cave", "Bridge", "Special Event", "Special Gifts"].includes(kind) ? kind : "",
  ].filter(Boolean);
  return { method, note: extra.join(", ") };
}

function parseBlazeVolt(text, giftsText) {
  const entries = [];
  const lines = text.split(/\r?\n/);
  let current = null;
  let columns = null; // [{ header, start }] for the table being read
  let inGrottoGuide = false;
  let grottoRarity = null;
  let grottoArea = null;
  const ENTRY = /(\S.*?) Lv\. (\d+)(?:-(\d+))? (\d+|--|BB2|VW2)%/g;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === "Hidden Grotto Guide") inGrottoGuide = true;

    const areaHeader = line.match(/^~{5,6} (.+?) ~{5,6}$/);
    if (areaHeader && inGrottoGuide) {
      // "Route 6 - Driftveil Entrance": a grotto on Route 6, so it joins Route 6's area.
      const [base, spot] = areaHeader[1].split(" - ");
      const known = [...new Set(entries.map((e) => e.area))];
      const area = known.find((a) => a === base) ?? known.find((a) => a.startsWith(`${base} (`)) ?? base;
      grottoArea = { area, spot };
      current = grottoArea;
      continue;
    }
    if (areaHeader) {
      current = areaName(areaHeader[1], " - ");
      columns = null;
      continue;
    }
    if (!current) continue;

    if (inGrottoGuide) {
      const rarity = line.match(/^(Common|Uncommon|Rare) Encounters:/);
      if (rarity) grottoRarity = rarity[1];
      else if (/^\S/.test(line)) grottoRarity = null;
      const bullet = line.match(/^\s*- (.+)$/);
      if (grottoRarity && bullet) {
        const resolved = resolveSpecies("bbvw2", bullet[1]);
        if (resolved) {
          entries.push({
            area: grottoArea.area, species: resolved.species, method: "hidden-grotto",
            note: [resolved.form, grottoArea.spot, grottoRarity].filter(Boolean).join(", "),
          });
        }
      }
      continue;
    }

    // A table header is followed by a line of dashes; it may hold two side-by-side columns.
    if (/^-{10,}/.test(lines[i + 1] ?? "") && line.trim().endsWith(":")) {
      columns = [...line.matchAll(/(\S.*?:)(?=\s{2,}|$)/g)].map((m) => ({
        start: m.index,
        ...bbvw2Method(m[1].slice(0, -1)),
      }));
      i++; // skip the dashes
      continue;
    }
    if (!columns || line.trim() === "") {
      if (line.trim() === "") columns = columns && lines[i + 1]?.trim() === "" ? null : columns;
      continue;
    }
    for (const m of line.matchAll(ENTRY)) {
      // Which column? Entries starting in the left half belong to the first one.
      const column = columns.length > 1 && m.index >= columns[1].start / 2 ? columns[1] : columns[0];
      const resolved = resolveSpecies("bbvw2", m[1]);
      if (!resolved) continue;
      const tag = m[4];
      entries.push({
        area: current.area, sub: current.sub, season: current.season, species: resolved.species, method: column.method,
        minLevel: Number(m[2]), maxLevel: Number(m[3] ?? m[2]),
        rate: /^\d+$/.test(tag) ? Number(tag) : undefined,
        note: [resolved.form, column.note].filter(Boolean).join(", "),
        versions: tag === "BB2" ? ["blaze-black-2-redux"] : tag === "VW2" ? ["volt-white-2-redux"] : undefined,
      });
    }
  }

  // Gifts: "Snivy, Tepig or Oshawott.\n---\nLocation: Aspertia City, Lookout Spot.\nLevel: 5"
  const giftBlocks = [...giftsText.matchAll(/^(.+)\.\r?\n---\r?\nLocation: ([^,.\n]+)[^\n]*\r?\nLevel: (\d+)/gm)];
  // Put a gift in the area of the same name, or the first part of it ("Relic Castle (Upper Floors)").
  const wildAreas = [...new Set(entries.map((e) => e.area))];
  const giftArea = (location) =>
    wildAreas.find((a) => a === location) ?? wildAreas.find((a) => a.startsWith(`${location} (`)) ?? location;
  const gifts = giftBlocks.map(([, list, location, level], index) => ({
    names: list.replace(/ Egg$/, "").split(/,\s*|\s+or\s+/),
    isEgg: list.endsWith(" Egg"),
    area: index === 0 ? "Starter" : giftArea(location.trim()),
    location: giftArea(location.trim()),
    level: Number(level),
  }));
  // The gifts doc follows the story too: a gift in a town with no wild encounters goes right
  // after the previous gift's area, so it lands in roughly the right place in the roadmap.
  let anchor = null;
  for (const gift of gifts) {
    const giftEntries = [];
    for (const name of gift.names) {
      const resolved = resolveSpecies("bbvw2", name);
      if (!resolved) continue;
      giftEntries.push({
        area: gift.area, species: resolved.species, method: gift.isEgg ? "gift-egg" : "gift",
        minLevel: gift.level, maxLevel: gift.level, note: resolved.form,
      });
    }
    const isNewArea = !entries.some((e) => e.area === gift.area);
    const anchorIndex = entries.findLastIndex((e) => e.area === anchor);
    if (gift.area === "Starter") entries.unshift(...giftEntries);
    else if (isNewArea && anchorIndex !== -1) entries.splice(anchorIndex + 1, 0, ...giftEntries);
    else entries.push(...giftEntries);
    anchor = gift.location; // the starter is handed out in Aspertia City, not in "Starter"
  }
  return entries;
}

// ---------- Blaze Black / Volt White ----------
// Drayano's original doc: areas between lines of "=", parts as "Wellspring Cave – 1F", then
// "Grass: Lillipup (20%), Pidgey (20%), ..." per method (a long list can wrap onto the next
// line). No levels. Legendaries come as "Legendary Encounter" / "Thundurus, Level 40" /
// "Route 10, Main Route, Blaze Black" / "Rustling Grass, 1%" (no method line: a one-off).
const BBVW_METHODS = {
  Grass: ["walk"], "Dark Grass": ["dark-grass"], "Rustling Grass": ["grass-spots"],
  Surfing: ["surf"], "Rippling Surfing": ["surf-spots"], Fishing: ["super-rod"], "Rippling Fishing": ["super-rod-spots"],
  Cave: ["walk"], "Dust Cloud": ["cave-spots"], "Bridge Shadow": ["bridge-spots"],
  "Deep Sand": ["walk", "Deep sand"], Tower: ["walk"], Puddle: ["walk", "Puddles"], "Rocky Grass": ["walk", "Rocky grass"],
};
const BBVW_VERSIONS = { "Blaze Black": "blaze-black", "Volt White": "volt-white" };

function parseBlazeVoltOriginal(text) {
  const entries = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  let area = null, sub, last = null, legendary = null;
  const add = (list, method, note) => {
    for (const m of list.matchAll(/([^,()]+?)\s*\((\d+)%\)/g)) {
      const resolved = resolveSpecies("bbvw", m[1].trim());
      if (resolved) entries.push({ area, sub, species: resolved.species, method, rate: Number(m[2]), note: [resolved.form, note].filter(Boolean).join(", ") });
    }
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^=+$/.test(line)) {
      area = lines.slice(i + 1).find(Boolean) ?? null;
      area = area?.trim();
      sub = undefined, last = null, legendary = null;
      i = lines.indexOf(lines.slice(i + 1).find(Boolean), i + 1);
      continue;
    }
    if (!area || !line) continue;
    if (/^(Legendary|Special) Encounter$/.test(line)) { legendary = {}; continue; }
    const one = line.match(/^(.+?), Level (\d+)$/);
    if (legendary && !legendary.species && one) {
      legendary.species = resolveSpecies("bbvw", one[1])?.species;
      legendary.level = Number(one[2]);
      continue;
    }
    if (legendary?.species && !legendary.place) {
      // "Route 10, Main Route, Blaze Black" → part "Main Route", Blaze Black only
      const parts = line.split(", ");
      const version = BBVW_VERSIONS[parts.at(-1)];
      if (version) parts.pop();
      if (parts[0] === area) parts.shift();
      legendary.place = parts.join(", ") || area;
      legendary.versions = version && [version];
      const how = lines[i + 1]?.match(/^([A-Za-z ]+), (\d+)%\.?$/);
      const [method, note] = (how && BBVW_METHODS[how[1]]) || ["static"];
      if (how) i++;
      entries.push({
        area, sub: legendary.place === area ? undefined : legendary.place, species: legendary.species, method,
        minLevel: legendary.level, maxLevel: legendary.level, rate: how ? Number(how[2]) : undefined,
        note: [note, how ? "Rare" : ""].filter(Boolean).join(", "), versions: legendary.versions,
      });
      legendary = null;
      continue;
    }
    const part = line.match(/^(.+?) – (.+)$/);
    if (part && !line.includes(":")) { sub = part[2]; last = null; continue; }
    const row = line.match(/^([A-Za-z ]+): (.*)$/);
    if (row && BBVW_METHODS[row[1]]) {
      last = BBVW_METHODS[row[1]];
      add(row[2], ...last);
      continue;
    }
    if (last && /\(\d+%\)/.test(line)) add(line, ...last); // a wrapped list
    else last = null;
  }
  return entries;
}

// ---------- Merging raw entries into areas ----------
const METHOD_ORDER = [
  "walk", "dark-grass", "grass-spots", "cave-spots", "bridge-spots", "surf", "surf-spots",
  "old-rod", "good-rod", "super-rod", "super-rod-spots", "rock-smash", "honey-tree", "hidden-grotto",
  "gift", "gift-egg", "static",
];
const methodRank = (m) => (METHOD_ORDER.includes(m) ? METHOD_ORDER.indexOf(m) : METHOD_ORDER.length);
const slug = (name) => name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function buildAreas(entries, starters) {
  const areas = new Map(); // area name → Map(key → encounter)
  areas.set("Starter", new Map()); // always first, filled by `starters` or the docs' gifts
  if (starters) {
    for (const s of starters) entries.unshift({ area: "Starter", species: s, method: "gift", minLevel: 5, maxLevel: 5 });
  }
  const subAreaOrder = new Map(); // area name → sub-areas in the order the docs list them
  for (const e of entries) {
    if (!areas.has(e.area)) areas.set(e.area, new Map());
    const subs = subAreaOrder.get(e.area) ?? subAreaOrder.set(e.area, []).get(e.area);
    if (!subs.includes(e.sub ?? "")) subs.push(e.sub ?? "");
    const note = [e.season, e.note].filter(Boolean).join(", ");
    const key = `${e.species}|${e.method}|${note}|${e.sub ?? ""}`;
    const perArea = areas.get(e.area);
    const existing = perArea.get(key);
    if (!existing) {
      perArea.set(key, { ...e, note, times: new Set(e.times ?? ALL_TIMES) });
      continue;
    }
    if (e.minLevel !== undefined) existing.minLevel = Math.min(existing.minLevel ?? Infinity, e.minLevel);
    if (e.maxLevel !== undefined) existing.maxLevel = Math.max(existing.maxLevel ?? 0, e.maxLevel);
    if (e.rate !== undefined) {
      existing.rate = e.times
        ? Math.max(existing.rate ?? 0, e.rate) // a separate time-of-day table: keep the best chance
        : (existing.rate ?? 0) + e.rate; // same table at several levels (Audino Lv. 2/3/4): add up
    }
    for (const t of e.times ?? ALL_TIMES) existing.times.add(t);
  }
  return [...areas.entries()].filter(([, perArea]) => perArea.size > 0).map(([name, perArea]) => ({
    id: slug(name),
    name,
    encounters: [...perArea.values()]
      .map(({ species, sub, method, minLevel, maxLevel, rate, note, times }) => {
        const notes = [note, times.size < 3 ? [...times].join("/") : ""].filter(Boolean);
        const out = { species, method };
        if (sub) out.subArea = sub;
        if (minLevel !== undefined) Object.assign(out, { minLevel, maxLevel });
        if (rate !== undefined && method !== "gift" && method !== "static") out.rate = Math.min(rate, 100);
        if (notes.length) out.note = notes.join(", ");
        return out;
      })
      .sort((a, b) => {
        const subs = subAreaOrder.get(name);
        return (
          subs.indexOf(a.subArea ?? "") - subs.indexOf(b.subArea ?? "") ||
          methodRank(a.method) - methodRank(b.method) ||
          (b.rate ?? 0) - (a.rate ?? 0)
        );
      }),
  }));
}

function write(hackId, source, entries, starters) {
  const own = entries.filter((e) => !e.versions || e.versions.includes(hackId));
  const areas = buildAreas(own, starters);
  writeFileSync(`${OUT}${hackId}.json`, JSON.stringify({ source, areas }) + "\n");
  console.log(`${hackId}.json: ${areas.length} areas, ${areas.reduce((n, a) => n + a.encounters.length, 0)} encounters`);
}

// ---------- Build ----------
const read = (name) => readFileSync(`${SRC}${name}`, "utf8");
const RP_DOCS = "https://github.com/zhenga8533-archive/renegade-platinum-wiki/tree/main/data/documentation";
const SGSS_DOCS = "https://github.com/zhenga8533-archive/sgss-wiki/tree/main/data/documentation";
const BBVW2_DOCS = "https://github.com/zhenga8533-archive/bbvw2-redux-wiki/tree/main/data/documentation";

const rp = parseRenegadePlatinum(read("renegade-platinum-wild.txt"));
write("renegade-platinum", RP_DOCS, rp, ["Turtwig", "Chimchar", "Piplup"]);

// Each entry was already tagged with the version(s) it belongs to.
const sgss = parseSacredGoldStormSilver(read("sgss-locations.txt"));
write("sacred-gold", SGSS_DOCS, sgss, ["Chikorita", "Cyndaquil", "Totodile"]);
write("storm-silver", SGSS_DOCS, sgss, ["Chikorita", "Cyndaquil", "Totodile"]);

// The gifts file's first entry is the starter, so no separate starter list here.
const bbvw2 = parseBlazeVolt(read("bbvw2-wild.txt"), read("bbvw2-gifts.txt"));
write("blaze-black-2-redux", BBVW2_DOCS, bbvw2);
write("volt-white-2-redux", BBVW2_DOCS, bbvw2);

const BBVW_DOCS = "https://github.com/zhenga8533-archive/bbvw-wiki/tree/main/src/files";
const bbvw = parseBlazeVoltOriginal(read("bbvw-wild.txt"));
write("blaze-black", BBVW_DOCS, bbvw, ["Snivy", "Tepig", "Oshawott"]);
write("volt-white", BBVW_DOCS, bbvw, ["Snivy", "Tepig", "Oshawott"]);

if (hasKaizoDocs()) {
  write("platinum-kaizo", KAIZO_SHEET, parsePlatinumKaizo(), ["Turtwig", "Chimchar", "Piplup"]);
} else {
  console.log("Skipping Platinum Kaizo: its docs aren't in data-source/hacks/platinum-kaizo/");
}

for (const [hack, names] of unknownNames) {
  console.log(`\n${hack}: ${names.size} names not recognised as species (skipped):\n  ${[...names].join(" | ")}`);
}
