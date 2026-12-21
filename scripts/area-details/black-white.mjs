// Black and White: trainers and items by area, from Bulbapedia's location pages (their raw
// wikitext, fetched through the MediaWiki API into data-source/bulbapedia/bw/<Page_title>.json).
// Facts only: who stands where, with which Pokémon at which level, and which items lie there.
//
// A page's "Trainers" section has a part per game ("Pokémon Black and White", "Pokémon Black 2
// and White 2", sometimes "Pokémon Black" or "Pokémon White" alone); only Black and White's is
// read. Regular trainers are {{Trainerentry|sprite|class|name|prize|count|dex|species|gender|
// level|held item|...}}, important ones a {{Party}} followed by one {{Pokémon}} per member.
// Items are {{Itemlist|item|where|Bl=yes|W=yes}}, the flags saying in which games.

import { existsSync, readFileSync } from "node:fs";

export const games = ["black", "white"];

const DIR = "data-source/bulbapedia/bw/";

/**
 * The pages in story order, each with where it goes on the roadmap: an area's name, or
 * [the page's own place, the area it's shown in] for towns and buildings that aren't areas.
 * (Big Stadium and Small Court are left out: their trainers change with the day of the week.)
 */
const PAGES = [
  ["Nuvema Town", ["Nuvema Town", "Route 1"]],
  ["Unova Route 1", "Route 1"],
  ["Accumula Town", ["Accumula Town", "Route 1"]],
  ["Unova Route 2", "Route 2"],
  ["Striaton City", "Striaton City"],
  ["Striaton Gym", ["Striaton Gym", "Striaton City"]],
  ["Dreamyard", "Dreamyard"],
  ["Unova Route 3", "Route 3"],
  ["Wellspring Cave", "Wellspring Cave"],
  ["Nacrene City", "Nacrene City"],
  ["Nacrene Gym", ["Nacrene Gym", "Nacrene City"]],
  ["Pinwheel Forest", "Pinwheel Forest"],
  ["Skyarrow Bridge", ["Skyarrow Bridge", "Pinwheel Forest"]],
  ["Castelia City", "Castelia City"],
  ["Castelia Gym", ["Castelia Gym", "Castelia City"]],
  ["Unova Route 4", "Route 4"],
  ["Desert Resort", "Desert Resort"],
  ["Relic Castle", "Relic Castle"],
  // The roadmap has Nimbasa's battles (N, Elesa) after Relic Castle.
  ["Nimbasa City", ["Nimbasa City", "Relic Castle"]],
  ["Nimbasa Gym", ["Nimbasa Gym", "Relic Castle"]],
  ["Unova Route 5", "Route 5"],
  ["Driftveil Drawbridge", "Driftveil Drawbridge"],
  ["Driftveil City", "Driftveil City"],
  ["Driftveil Gym", ["Driftveil Gym", "Driftveil City"]],
  ["Cold Storage", "Cold Storage"],
  ["Unova Route 6", "Route 6"],
  ["Chargestone Cave", "Chargestone Cave"],
  ["Mistralton Cave", "Mistralton Cave"],
  // Skyla comes after Mistralton Cave on the roadmap.
  ["Mistralton City", ["Mistralton City", "Mistralton Cave"]],
  ["Mistralton Gym", ["Mistralton Gym", "Mistralton Cave"]],
  ["Unova Route 7", "Route 7"],
  ["Celestial Tower", "Celestial Tower"],
  ["Twist Mountain", "Twist Mountain"],
  ["Icirrus City", "Icirrus City"],
  ["Icirrus Gym", ["Icirrus Gym", "Icirrus City"]],
  ["Dragonspiral Tower", "Dragonspiral Tower"],
  ["Unova Route 8", "Route 8"],
  ["Moor of Icirrus", "Moor of Icirrus"],
  ["Tubeline Bridge", ["Tubeline Bridge", "Route 9"]],
  ["Unova Route 9", "Route 9"],
  ["Shopping Mall Nine", ["Shopping Mall Nine", "Route 9"]],
  // Drayden comes after Route 9 on the roadmap.
  ["Opelucid City", ["Opelucid City", "Route 9"]],
  ["Opelucid Gym", ["Opelucid Gym", "Route 9"]],
  ["Unova Route 10", "Route 10"],
  ["Victory Road (Black and White)", "Victory Road"],
  ["N's Castle", "N's Castle"],
  // Post-game
  ["Unova Route 11", "Route 11"],
  ["Village Bridge", "Village Bridge"],
  ["Unova Route 12", "Route 12"],
  ["Lacunosa Town", ["Lacunosa Town", "Route 12"]],
  ["Unova Route 13", "Route 13"],
  ["Giant Chasm", "Giant Chasm"],
  ["Undella Town", "Undella Town"],
  ["Undella Bay", "Undella Bay"],
  ["Unova Route 14", "Route 14"],
  ["Abundant Shrine", "Abundant Shrine"],
  // Black City is only in Black, White Forest only in White; both lie at the west end of Route 15.
  ["Black City", ["Black City", "Route 15"]],
  ["White Forest", ["White Forest", "Route 15"]],
  ["Unova Route 15", "Route 15"],
  ["Marvelous Bridge", "Marvelous Bridge"],
  ["Unova Route 16", "Route 16"],
  ["Lostlorn Forest", "Lostlorn Forest"],
  ["Unova Route 17", "Route 17"],
  ["Unova Route 18", "Route 18"],
  ["P2 Laboratory", "P2 Laboratory"],
  ["Challenger's Cave", "Challenger's Cave"],
  ["Liberty Garden", "Liberty Garden"],
  // Reached by train from Nimbasa City after the Elite Four.
  ["Anville Town", ["Anville Town", "Route 16"]],
];

const fileFor = (title) => `${DIR}${title.replace(/[ /]/g, "_")}.json`;

// ---------- Wikitext ----------

/** Splits a template's or link's inside at its own "|"s, not those of templates or links in it. */
function splitArgs(text) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const two = text.slice(i, i + 2);
    if (two === "{{" || two === "[[") {
      depth++;
      i++;
    } else if ((two === "}}" || two === "]]") && depth > 0) {
      depth--;
      i++;
    } else if (text[i] === "|" && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

/** A template's arguments: positional ones in `args`, named ones ("36=…", "level = 12") in `named`. */
function templateArgs(inner) {
  const [name, ...rest] = splitArgs(inner);
  const args = [];
  const named = {};
  for (const part of rest) {
    const m = part.match(/^\s*([A-Za-z0-9 _]+?)\s*=([\s\S]*)$/);
    if (m && !/^\d+$/.test(m[1])) named[m[1].toLowerCase()] = m[2].trim();
    else if (m && Number(m[1]) > 30) named[m[1]] = m[2].trim();
    else args.push(part);
  }
  return { name: name.trim().toLowerCase(), args, named };
}

/**
 * The page as a list of headings ({ heading, level }) and top-level templates
 * ({ template, args, named }), in order.
 */
function tokens(text) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("{{", i)) {
      let depth = 0;
      let j = i;
      for (; j < text.length; j++) {
        if (text.startsWith("{{", j)) {
          depth++;
          j++;
        } else if (text.startsWith("}}", j)) {
          depth--;
          j++;
          if (depth === 0) break;
        }
      }
      const { name, args, named } = templateArgs(text.slice(i + 2, j - 1));
      out.push({ template: name, args, named });
      i = j + 1;
      continue;
    }
    if ((i === 0 || text[i - 1] === "\n") && text[i] === "=") {
      const end = text.indexOf("\n", i);
      const line = text.slice(i, end < 0 ? undefined : end);
      const m = line.match(/^(=+)\s*(.*?)\s*\1\s*$/);
      if (m) out.push({ heading: m[2], level: m[1].length });
      i = end < 0 ? text.length : end + 1;
      continue;
    }
    i++;
  }
  return out;
}

/** Wikitext to plain text: links, small templates, tags and markup removed. */
function plain(text = "") {
  let t = text;
  for (let n = 0; n < 5; n++) {
    t = t
      .replace(/\{\{(?:tt|explain)\|([^{}|]*)\|[^{}]*\}\}/gi, "$1")
      .replace(/\{\{color2\|[^{}|]*\|(?:[^{}|]*\|)?([^{}|]*)\}\}/gi, "$1")
      .replace(/\{\{PK\}\}\{\{MN\}\}/g, "Pokémon")
      .replace(/\{\{badge\|([^{}|]*)\}\}/gi, "$1 Badge")
      .replace(/\{\{colorlink\|([^{}|]*)(?:\|[^{}]*)?\}\}/gi, "$1")
      .replace(/\{\{(?:p|tc|m|t|i|a|ab|type|DL)\|(?:[^{}|]*\|)?([^{}|]*)\}\}/gi, "$1")
      .replace(/\{\{TM\|(\d+)\|([^{}|]*)\}\}/gi, "TM$1 $2")
      .replace(/\{\{HM\|(\d+)\|([^{}|]*)\}\}/gi, "HM$1 $2")
      .replace(/\{\{game\|([^{}|]*)(?:\|[^{}]*)?\}\}/gi, "$1")
      .replace(/\{\{B2W2\}\}/gi, "Black 2 and White 2")
      .replace(/\{\{[^{}]*\}\}/g, "")
      .replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, "$1");
  }
  return t
    .replace(/<[^>]*>/g, " ")
    .replace(/'{2,}/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Which of Black and White a heading is about: ["black", "white"], one of them, [] for another game, or null. */
function headingGames(text) {
  const t = plain(text);
  if (/\b2\b|B2W2|Black 2|White 2/.test(t)) return [];
  const black = /\bBlack\b|\bBW\b/.test(t);
  const white = /\bWhite\b|\bBW\b/.test(t);
  if (/Black and White|\bBW\b/.test(t)) return ["black", "white"];
  if (black || white) return [black && "black", white && "white"].filter(Boolean);
  return null;
}

// Sections whose trainers aren't the ones met on the way: rematches, Black City's changing
// residents, other modes.
const SKIP_SECTION = /Rematch|Residents|Initial point value|Challenge Mode|Easy Mode|Trainer Tips|List of Trainers/i;

// ---------- Reading a page ----------

/** "Farfetch'd" → "Farfetch’d", as the app spells it. */
const speciesName = (text) => plain(text).replace(/'/g, "’");

/** "Spr BW Waiter.png" trainers and {{Party}} battles of this game, with their notes. */
function pageTrainers(toks, gameId) {
  const trainers = [];
  const stack = [];
  let note = null;
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    if (tok.heading !== undefined) {
      while (stack.length && stack.at(-1).level >= tok.level) stack.pop();
      stack.push(tok);
      note = null;
      continue;
    }
    if (!stack.some((h) => /\bTrainers\b/i.test(plain(h.heading)))) continue;
    if (stack.some((h) => SKIP_SECTION.test(plain(h.heading)))) continue;
    const forGames = [...stack].reverse().map((h) => headingGames(h.heading)).find((g) => g !== null);
    if (tok.template === "trainerdiv") {
      // A label starts a group of trainers, which the next label or the table's end closes.
      const label = plain(tok.args[1] ?? "");
      if (label) note = /^(Requires|After|Before|Accessible)/i.test(label) ? label.replace(/\s*\b(B|W)$/, "") : null;
      continue;
    }
    if (tok.template === "trainerheader" || tok.template === "trainerfooter") note = null;
    if (tok.template === "trainerentry") {
      if (forGames ? !forGames.includes(gameId) : !/Spr BW /.test(tok.args[0])) continue;
      const [, cls, name, prize, count] = tok.args.map((a) => a.trim());
      const mons = [];
      for (let k = 0; k < Number(count); k++) {
        const species = speciesName(tok.args[6 + k * 5]);
        const level = Number(plain(tok.args[8 + k * 5]));
        if (species && level) mons.push([species, level]);
      }
      if (!mons.length) continue;
      const battle = plain(prize).match(/(Double|Triple|Rotation) Battle/)?.[0];
      const notes = [battle, note].filter(Boolean).join(" · ");
      trainers.push({ name: `${plain(cls)} ${plain(name)}`.trim(), mons, ...(notes ? { note: notes } : {}) });
      continue;
    }
    if (tok.template === "party") {
      const game = tok.named.game?.toUpperCase();
      if (forGames ? !forGames.includes(gameId) : game !== "BW") continue;
      if (game && game !== "BW" && !/^(BLACK|WHITE)$/.test(game)) continue;
      const cls = plain(tok.named.class);
      if (/Leader|Elite Four|Champion/i.test(cls)) continue;
      // The roadmap's battle with him is spelt "Ghestsis", so the usual skip of milestone bosses misses him.
      if (/Ghetsis/i.test(plain(tok.named.name))) continue;
      const mons = [];
      for (let j = i + 1; j < toks.length && toks[j].template !== "party/end" && toks[j].template !== "party"; j++) {
        if (toks[j].template === "pokémon") mons.push([speciesName(toks[j].named.pokemon), Number(plain(toks[j].named.level))]);
      }
      const name = `${cls} ${plain(tok.named.name)}`.trim();
      // A team per starter: the first is enough.
      if (/PlayerChoice/i.test(tok.named.caption ?? "") && trainers.some((t) => t.name === name)) continue;
      if (mons.length && mons.every(([s, l]) => s && l)) trainers.push({ name, mons });
    }
  }
  return trainers;
}

// Items not picked up on the way: shops, trades, Pokémon holding them, other games' features.
const NOT_ON_THE_WAY = /Held by|trad(e|ed|ing)\b|Dream World|Global Link|Funfest|Poké Mart|\bbuy|purchase|Pokéwalker|event/i;
// (Phenomenon: what dust clouds and rippling water may hold, not items lying there)
const SKIP_ITEMS_SECTION = /Fake items|Hidden Grotto|Phenomen/i;
const GAME_FLAG = { black: "bl", white: "w" };

function pageItems(toks, gameId) {
  const items = [];
  const stack = [];
  for (const tok of toks) {
    if (tok.heading !== undefined) {
      while (stack.length && stack.at(-1).level >= tok.level) stack.pop();
      stack.push(tok);
      continue;
    }
    if (tok.template !== "itemlist") continue;
    if (!stack.some((h) => /\bItems\b/i.test(plain(h.heading))) || stack.some((h) => SKIP_ITEMS_SECTION.test(plain(h.heading)))) continue;
    if (!/^yes$/i.test(tok.named[GAME_FLAG[gameId]] ?? "")) continue;
    const where = plain(tok.args[1] ?? "");
    if (NOT_ON_THE_WAY.test(where)) continue;
    // The first argument names the bag icon ("Amulet Coin III", "None" for a key item's own
    // sprite); `display` the item itself, linked ("[[Dowsing Machine|Dowsing MCHN]] ×3").
    const display = tok.named.display ?? "";
    const machine = plain(display).match(/^(TM|HM)\d+ .+?(?=\s*×|$)/);
    const linked = display.match(/\[\[([^\]|#]+)/)?.[1];
    let name = machine?.[0] ?? linked?.trim() ?? plain(tok.args[0]);
    if (name === "Upgrade") name = "Up-Grade";
    // (Props: Musical costume pieces)
    if (!name || name === "None" || name === "Prop" || /^(TM|HM) /.test(name)) continue;
    const hidden = /\(hidden\)/i.test(where);
    // A gift: "Received from a Scientist on Thumb Pier" → "From a Scientist on Thumb Pier"
    const gift = /^(From|Given|Received|Obtained|Gift|Reward)\b/i.test(where);
    const note = where
      .replace(/^(Received|Given|Obtained|Gift|Reward)\s+(from|by)\s+/i, "From ")
      .replace(/\s*\(.*?\)\s*/g, " ")
      .replace(/\s*\*$/, "")
      .trim();
    items.push({ name, ...(hidden ? { hidden: true } : {}), ...(gift ? { note } : {}) });
  }
  return items;
}

export default function build(areas, gameId) {
  if (!PAGES.every(([title]) => existsSync(fileFor(title)))) return null;
  return PAGES.map(([title, place]) => {
    const text = JSON.parse(readFileSync(fileFor(title), "utf8")).parse.wikitext;
    const toks = tokens(text);
    return { place, trainers: pageTrainers(toks, gameId), items: pageItems(toks, gameId) };
  });
}
