// Reads Platinum Kaizo's documentation: the community "Platinum Kaizo Docs" spreadsheet, whose
// tabs are saved as CSV in data-source/hacks/platinum-kaizo/ (git-ignored; see CREDITS.md).
// Only facts are taken from it: wild Pokémon, trainers' teams and the Pokémon's changes.
//
// The trainer tabs ("Roark Split" to "Elite Four Split") follow the story: a heading for each
// place, then its trainers, each a block of rows with up to six Pokémon side by side:
//
//   (id) | Youngster Tristan
//          Lv 5 Zigzagoon ♂ | | Lv 5 Sentret ♂ | ...   "Pokémon"
//          Hasty | Gluttony | Docile | ...                "Nature/Abillity"
//          Silk Scarf | | Silk Scarf | ...                "Item"
//          Quick Attack | | Quick Attack | ...            "Moves", then three more rows of moves
//
// The Elite Four and Cynthia have no id row: their name is a heading of its own.

import { existsSync, readFileSync } from "node:fs";

export const KAIZO_DIR = "data-source/hacks/platinum-kaizo/";
export const KAIZO_SHEET = "https://docs.google.com/spreadsheets/d/1y95UYKY9HNgZjUlbeZbQ3BWf5IqcFqAkmstC-OSa6vc";
export const SPLITS = ["Roark", "Gardenia", "Fantina", "Maylene", "Wake", "Byron", "Candice", "Volkner", "Galactic", "Elite Four"];

export const hasKaizoDocs = () => existsSync(`${KAIZO_DIR}Encounters.full.csv`) && existsSync(`${KAIZO_DIR}Roark_Split.csv`);

/** A CSV file as rows of cells (quoted cells can hold commas, quotes and line breaks). */
export function readCsv(path) {
  const text = readFileSync(path, "utf8");
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// The roadmap's battles, in story order (see build-platinum-kaizo.mjs):
// [id, name, kind, the docs' trainer ids (or a title for those without), shown location, gym type]
export const KAIZO_BATTLES = [
  ["b2", "Barry", "rival", [247, 248, 249]],
  ["1", "Roark", "gym-leader", [246], null, "rock"],
  ["mars1", "Mars", "evil-team", [295]],
  ["2", "Gardenia", "gym-leader", [315], null, "grass"],
  ["jup1", "Jupiter", "evil-team", [406], "Eterna Building"],
  ["3", "Fantina", "gym-leader", [318], null, "ghost"],
  ["b3", "Barry", "rival", [470, 471, 472], "Route 209"],
  ["4", "Maylene", "gym-leader", [317], null, "fighting"],
  ["b4", "Barry", "rival", [473, 474, 475]],
  ["5", "Crasher Wake", "gym-leader", [316], null, "water"],
  ["jup2", "Jupiter", "evil-team", [441]],
  ["cyr1", "Cyrus", "evil-team", [913]],
  ["b5", "Barry", "rival", [476, 477, 478]],
  ["6", "Byron", "gym-leader", [250], null, "steel"],
  ["sat1", "Saturn & Titan", "evil-team", [408, 433]],
  ["mars2", "Mars & Terra", "evil-team", [405, 387]],
  ["7", "Candice", "gym-leader", [319], null, "ice"],
  ["8", "Volkner", "gym-leader", [320], null, "electric"],
  ["cyr2", "Cyrus", "evil-team", [403]],
  ["sat2", "Saturn", "evil-team", [409]],
  ["mnj", "Mars & Jupiter", "evil-team", [528, 407], "Spear Pillar"],
  ["cyr3", "Cyrus", "evil-team", [404]],
  ["b6", "Barry", "rival", [479, 480, 481], "Pokémon League"],
  ["e1", "Aaron", "elite-four", ["Elite Four Aaron"], "Elite Four", "bug"],
  ["e2", "Bertha", "elite-four", ["Elite Four Bertha"], "Elite Four", "ground"],
  ["e3", "Flint", "elite-four", ["Elite Four Flint"], "Elite Four", "fire"],
  ["e4", "Lucian", "elite-four", ["Elite Four Lucian"], "Elite Four", "psychic"],
  ["c", "Cynthia", "champion", ["Champion Cynthia"], "Champion"],
];

const MON_COLUMNS = [5, 7, 9, 11, 13, 15];
const tidy = (s) => (s ?? "").replace(/\s+/g, " ").trim();

/**
 * Every trainer in the split tabs, in story order:
 * { split, place, id?, title, mons: [{ species, level, gender?, nature?, ability?, item?, moves }] }
 * `place` is the heading the trainer is under, as written ("Route 213 (PERMANENT RAIN)").
 */
export function readKaizoTrainers() {
  const trainers = [];
  for (const split of SPLITS) {
    const rows = readCsv(`${KAIZO_DIR}${split.replace(/ /g, "_")}_Split.csv`);
    // The tab's first place is in its title: "PLATINUM KAIZO - ROARK SPLIT AI Flag Key: Route 202"
    let place = tidy(rows[0][5].split("AI Flag Key:")[1]);
    let trainer = null;
    let previousPlace = place;
    const isMonRow = (r) => /^Lv\.? ?\d+ /.test(tidy(r[5]));
    const blank = (r) => !r.some((c) => tidy(c));
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      if (blank(r)) continue;
      if (/^\d+$/.test(tidy(r[1])) && tidy(r[5])) {
        trainer = { split, place, id: Number(tidy(r[1])), title: tidy(r[5]), mons: [] };
        trainers.push(trainer);
        continue;
      }
      if (isMonRow(r)) {
        if (!trainer || trainer.mons.length) {
          // A heading straight before Pokémon is a trainer without an id: the Elite Four and
          // Cynthia, each in a room of their own, or a few others ("Maid Yoki"), where they are.
          const title = place;
          if (!/^(Elite Four|Champion)\b/.test(title)) place = previousPlace;
          trainer = { split, place, title, mons: [] };
          trainers.push(trainer);
        }
        // The rows after the Pokémon: nature and ability, item, then up to four moves.
        const [natures, items, ...moveRows] = rows.slice(i + 1, i + 7);
        for (const col of MON_COLUMNS) {
          const m = tidy(r[col]).match(/^Lv\.? ?(\d+) (.+?)(?: ([♂♀]))?$/);
          if (!m) continue;
          const item = tidy(items?.[col]);
          trainer.mons.push({
            species: m[2], level: Number(m[1]),
            ...(m[3] && { gender: m[3] === "♂" ? "male" : "female" }),
            ...(tidy(natures?.[col]) && { nature: tidy(natures[col]) }),
            ...(tidy(natures?.[col + 1]) && { ability: tidy(natures[col + 1]) }),
            ...(item && !/^\(?None\)?$/.test(item) && { item }),
            moves: moveRows.map((row) => tidy(row?.[col])).filter(Boolean),
          });
        }
        i += 6;
        continue;
      }
      // Anything else with text only where trainers' names go is the next place's heading.
      if (tidy(r[5]) && !tidy(r[1]) && !tidy(r[2]) && r.slice(6).every((c) => !tidy(c))) {
        previousPlace = place;
        place = tidy(r[5]);
        trainer = null;
      }
    }
  }
  return trainers;
}

/**
 * The wild Pokémon tab ("Encounters", saved in full as Encounters.full.csv): a column pair
 * (species, level) per place, under its map number and name; rows grouped by method.
 * Returns [{ map, name, slots: [{ method, label, rate, species, minLevel, maxLevel }] }].
 */
export function readKaizoEncounters() {
  const rows = readCsv(`${KAIZO_DIR}Encounters.full.csv`);
  const [maps, names] = rows;
  const places = [];
  for (let col = 1; col < names.length; col += 2) {
    if (!tidy(names[col])) continue;
    const slots = [];
    let section = null;
    for (const r of rows.slice(2)) {
      const first = tidy(r[0]);
      if (first && !first.endsWith("%")) { section = first; continue; }
      const species = tidy(r[col]);
      const levels = tidy(r[col + 1]).match(/^(\d+)(?:-(\d+))?$/);
      if (!species || /^-+$|#REF/.test(species) || !levels || levels[1] === "0") continue;
      slots.push({ section, rate: parseFloat(first), species, minLevel: Number(levels[1]), maxLevel: Number(levels[2] ?? levels[1]) });
    }
    places.push({ map: tidy(maps[col]), name: tidy(names[col]), slots });
  }
  return places;
}

const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const PLACE_AREAS = [
  [/^Trainer School|^Jubilife/, "jubilife-city"],
  [/^Team Galactic Eterna Building/, "eterna-city"],
  [/^Hearthome City/, "hearthome-city"],
  [/^Café/, "route-210"],
  [/^Valor Lakefront/, "valor-lakefront"],
  [/^Pokemon Mansion/, "route-212"],
  [/^Oreburgh Gate/, "oreburgh-gate"],
  [/^(Veilstone Warehouse|Galactic HQ)/, "veilstone-city"],
  [/^Mount Coronet/, "mt-coronet"],
  [/^(Coronet Highlands|Spear Pillar)/i, "coronet-highlands"],
  [/^(Pokémon League|Elite Four|Champion)/, "victory-road"],
];
/**
 * For a hack's areas: the docs' heading → [area id (or null), the place's own name], e.g.
 * "Pastoria City Gym (PERMANENT RAIN)" → ["pastoria-city", "Pastoria Gym"].
 */
export function makeKaizoPlaces(areas) {
  const ids = new Set(areas.map((a) => a.id));
  return (heading) => {
    const name = heading.replace(/\(.*?\)|\*/g, "").replace(/ - .*$/, "").trim();
    const title = name === name.toUpperCase() ? name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : name;
    const gym = title.match(/^(\w+)(?: City)? Gym/);
    const id =
      PLACE_AREAS.find(([re]) => re.test(title))?.[1] ??
      (gym && areas.find((a) => [`${slug(gym[1])}-city`, `${slug(gym[1])}-town`].includes(a.id))?.id) ??
      (title.match(/^Route (\d+)/) && `route-${title.match(/^Route (\d+)/)[1]}`) ??
      slug(title);
    return [ids.has(id) ? id : null, gym ? `${gym[1]} Gym` : title];
  };
}

const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
// Gen 4 spellings whose letters differ from today's, not just spaces and hyphens
const MOVE_ALIASES = { hijumpkick: "High Jump Kick", vicegrip: "Vise Grip", faintattack: "Feint Attack", softboiled: "Soft-Boiled", smokescreen: "Smokescreen", smellingsalt: "Smelling Salts" };

/**
 * Today's name for a move as the docs spell it ("ThunderPunch" → "Thunder Punch"), from a list
 * of names; "HP Fire" is Hidden Power. Names the list doesn't have (the hack's own, like
 * "Weather Ball Water") stay as they are.
 */
export function makeMoveNamer(names) {
  const byKey = new Map(names.map((n) => [squash(n), n]));
  return (raw) => {
    const name = tidy(raw);
    if (/^HP [A-Z]/.test(name)) return "Hidden Power";
    return byKey.get(squash(name)) ?? MOVE_ALIASES[squash(name)] ?? name;
  };
}
