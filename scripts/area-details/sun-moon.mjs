// Sun and Moon: trainers and items by area, from Bulbapedia's location pages (their raw
// wikitext, fetched through the MediaWiki API into data-source/bulbapedia/sm/<Page_title>.json).
// Facts only: who stands where, with which Pokémon at which level, and which items lie there.
//
// A page's "Trainers" section has a part per game ("Pokémon Sun and Moon", "Pokémon Ultra Sun and
// Ultra Moon", sometimes "Pokémon Sun" or "Pokémon Moon" alone); only Sun and Moon's is read.
// Inside it, sub-headings name a part of the place ("Hau'oli Outskirts") or a moment
// ("Post-game"). Regular trainers are {{Trainerentry|sprite|class|name|prize|count|dex|species|
// gender|level|held item|...}}, important ones a {{Party}} (whose `game` says which games)
// followed by one {{Pokémon}} per member. Items are {{Itemlist|item|where|Su=yes|M=yes}}, the
// flags saying in which games.

import { existsSync, readFileSync } from "node:fs";

export const games = ["sun", "moon"];

const DIR = "data-source/bulbapedia/sm/";

/**
 * The pages in story order, each with where it goes on the roadmap: an area's name, or
 * [the page's own place, the area it's shown in] for towns and buildings that aren't areas.
 * Left out: the Battle Royal Dome (battle royals), the Battle Tree and the Battle Buffet
 * (facilities), the Pokémon League (milestones) and pages with no Sun/Moon trainers or items.
 */
const PAGES = [
  // Melemele Island
  ["Iki Town", ["Iki Town", "Route 1"]],
  ["Alola Route 1", "Route 1"],
  ["Trainers' School (Alola)", ["Trainers' School", "Route 1"]],
  ["Hau'oli City", "Hau'oli City"],
  ["Alola Route 2", "Route 2"],
  ["Berry fields (Alola)", "Alola Berry Fields"],
  ["Hau'oli Cemetery", "Hau'oli Cemetery"],
  ["Big Wave Beach", ["Big Wave Beach", "Route 2"]],
  ["Verdant Cavern", "Verdant Cavern"],
  ["Alola Route 3", "Route 3"],
  ["Melemele Meadow", "Melemele Meadow"],
  ["Seaward Cave", "Seaward Cave"],
  ["Kala'e Bay", "Kala'e Bay"],
  ["Ten Carat Hill", "Ten Carat Hill"],
  ["Melemele Sea", "Melemele Sea"],
  // Akala Island
  ["Heahea City", ["Heahea City", "Route 4"]],
  ["Alola Route 4", "Route 4"],
  ["Paniola Town", "Paniola Town"],
  ["Paniola Ranch", "Paniola Ranch"],
  ["Alola Route 5", "Route 5"],
  ["Brooklet Hill", "Brooklet Hill"],
  ["Alola Route 6", "Route 6"],
  ["Royal Avenue", ["Royal Avenue", "Route 6"]],
  ["Alola Route 7", "Route 7"],
  ["Wela Volcano Park", "Wela Volcano Park"],
  ["Alola Route 8", "Route 8"],
  ["Lush Jungle", "Lush Jungle"],
  ["Diglett's Tunnel", "Diglett's Tunnel"],
  ["Konikoni City", ["Konikoni City", "Route 9"]],
  ["Alola Route 9", "Route 9"],
  ["Memorial Hill", "Memorial Hill"],
  ["Akala Outskirts", "Akala Outskirts"],
  ["Ruins of Life", "Ruins of Life"],
  ["Hano Beach", "Hano Beach"],
  ["Hano Grand Resort", ["Hano Grand Resort", "Hano Beach"]],
  // Ula'ula Island
  ["Malie City", "Malie City"],
  ["Malie Garden", "Malie Garden"],
  ["Alola Route 10", "Route 10"],
  ["Mount Hokulani", "Mount Hokulani"],
  ["Hokulani Observatory", ["Hokulani Observatory", "Mount Hokulani"]],
  ["Alola Route 11", "Route 11"],
  ["Alola Route 12", "Route 12"],
  ["Blush Mountain", "Blush Mountain"],
  ["Ula'ula Beach", "Secluded Shore"],
  ["Alola Route 13", "Route 13"],
  ["Tapu Village", "Tapu Village"],
  ["Alola Route 15", "Route 15"],
  ["Aether House", ["Aether House", "Route 15"]],
  ["Alola Route 14", "Route 14"],
  ["Thrifty Megamart (Abandoned Site)", "Thrifty Megamart"],
  ["Alola Route 16", "Route 16"],
  ["Ula'ula Meadow", "Ula'ula Meadow"],
  ["Lake of the Sunne", "Lake of the Sunne"],
  ["Lake of the Moone", "Lake of the Moone"],
  ["Alola Route 17", "Route 17"],
  ["Po Town", ["Po Town", "Route 17"]],
  ["Shady House", ["Shady House", "Route 17"]],
  ["Haina Desert", "Haina Desert"],
  ["Ruins of Abundance", "Ruins of Abundance"],
  ["Aether Paradise", "Aether Paradise"],
  // Poni Island
  ["Seafolk Village", "Seafolk Village"],
  ["Poni Wilds", "Poni Wilds"],
  ["Ancient Poni Path", "Ancient Poni Path"],
  ["Poni Breaker Coast", "Poni Breaker Coast"],
  ["Ruins of Hope", "Ruins of Hope"],
  ["Exeggutor Island", "Exeggutor Island"],
  ["Vast Poni Canyon", "Vast Poni Canyon"],
  ["Altar of the Sunne", "Altar of the Sunne"],
  ["Altar of the Moone", "Altar of the Moone"],
  ["Mount Lanakila", "Mount Lanakila"],
  // Post-game
  ["Poni Grove", "Poni Grove"],
  ["Poni Plains", "Poni Plains"],
  ["Poni Meadow", "Poni Meadow"],
  ["Poni Coast", "Poni Coast"],
  ["Poni Gauntlet", "Poni Gauntlet"],
  ["Ruins of Conflict", "Ruins of Conflict"],
  ["Resolution Cave", "Resolution Cave"],
  // The Eevee users, after the Elite Four.
  ["Tide Song Hotel", ["Tide Song Hotel", "Route 4"]],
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
    const m = part.match(/^\s*([A-Za-z0-9 _-]+?)\s*=([\s\S]*)$/);
    if (m && !/^\d+$/.test(m[1])) named[m[1].toLowerCase()] = m[2].trim();
    else if (m && Number(m[1]) > 30) named[m[1]] = m[2].trim();
    else args.push(part);
  }
  return { name: name.trim().toLowerCase(), args, named };
}

/**
 * The page as a list of headings ({ heading, level }), ";" labels ({ label }) and top-level
 * templates ({ template, args, named }), in order.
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
    const lineStart = i === 0 || text[i - 1] === "\n";
    if (lineStart && (text[i] === "=" || text[i] === ";")) {
      const end = text.indexOf("\n", i);
      const line = text.slice(i, end < 0 ? undefined : end);
      const m = line.match(/^(=+)\s*(.*?)\s*\1\s*$/);
      if (m) out.push({ heading: m[2], level: m[1].length });
      else if (line[0] === ";") out.push({ label: line.slice(1).trim() });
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
      .replace(/\{\{tccolor\|[^{}|]*\|[^{}|]*\|([^{}|]*)\}\}/gi, "Team Skull $1")
      .replace(/\{\{PK\}\}\{\{MN\}\}/g, "Pokémon")
      .replace(/\{\{player\}\}/gi, "the player")
      .replace(/\{\{rt\|(\d+)(?:\|[^{}]*)?\}\}/gi, "Route $1")
      .replace(/\{\{colorlink\|([^{}|]*)(?:\|[^{}]*)?\}\}/gi, "$1")
      .replace(/\{\{(?:p|tc|m|t|i|a|ab|al|an|type|DL|pkmn|prof|ga|rt|isl)\|(?:[^{}|]*\|)?([^{}|]*)\}\}/gi, "$1")
      .replace(/\{\{TM\|(\d+)\|([^{}|]*)\}\}/gi, "TM$1 $2")
      .replace(/\{\{game\|([^{}|]*)(?:\|[^{}]*)?\}\}/gi, "$1")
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

/** Which of Sun and Moon a heading is about: ["sun", "moon"], one of them, [] for another game, or null. */
function headingGames(text) {
  const t = plain(text);
  if (/Ultra|Special Demo|\bUSUM\b/.test(t)) return [];
  if (/Sun and (Pokémon )?Moon|\bSM\b/.test(t)) return ["sun", "moon"];
  const sun = /\bSun\b/.test(t);
  const moon = /\bMoon\b/.test(t);
  if (sun || moon) return [sun && "sun", moon && "moon"].filter(Boolean);
  return null;
}

/** Which of Sun and Moon a {{Party}}'s `game` is: "SM", "Su", "M", "SMUSUM"... */
function partyGames(game = "") {
  const g = plain(game).toUpperCase();
  if (/^SM/.test(g)) return ["sun", "moon"];
  if (g === "SU" || g === "S") return ["sun"];
  if (g === "M" || g === "MO") return ["moon"];
  return [];
}

// A heading that's a game's part of the page, a moment, or the place as a whole rather than a
// part of it with a name of its own.
const MOMENT = /^(Post-game|After\b|Before\b|First (visit|battle)|Festival battle|Grand trial)/i;
const WHOLE = /\bproper$|\bhalf$|^(Outside|Exterior|Base|Peak)$/i;
// Parts that aren't fights along the way.
const SKIP_SECTION = /Multi Battle partners|Rematch/i;

/** The part of a page a token is in: { games, sub, notes, skip } from the headings above it. */
function context(stack) {
  let forGames = null;
  let sub = null;
  const notes = [];
  let skip = false;
  for (const h of stack) {
    const text = plain(h.heading);
    if (h.level <= 2) continue;
    const g = headingGames(text);
    if (g !== null) forGames = g;
    else if (SKIP_SECTION.test(text)) skip = true;
    else if (MOMENT.test(text)) notes.push(text);
    else if (!WHOLE.test(text)) sub = text.replace(/^[^:]*:\s*(?=Lusamine)/, "");
  }
  return { forGames, sub, notes, skip };
}

// ---------- Reading a page ----------

/** Trainers of this game on a page, each with the part of the page it's in. */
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
    if (!stack.some((h) => h.level === 2 && /^Trainers$/i.test(plain(h.heading)))) continue;
    const { forGames, sub, notes, skip } = context(stack);
    if (skip) continue;
    if (tok.label !== undefined) {
      const label = plain(tok.label);
      note = /^(Requires|After|Before|Accessible)/i.test(label) ? label : null;
      continue;
    }
    if (tok.template === "trainerdiv") {
      // A label starts a group of trainers, which the next label or the table's end closes.
      const label = plain(tok.args[1] ?? "");
      note = label && /^(Requires|After|Before|Accessible)/i.test(label) ? label : null;
      continue;
    }
    if (tok.template === "trainerheader" || tok.template === "trainerfooter") note = null;
    const withNotes = (t) => {
      const all = [...notes, note].filter(Boolean).join(" · ");
      return { ...t, sub, ...(all ? { note: all } : {}) };
    };
    if (tok.template === "trainerentry") {
      if (forGames && !forGames.includes(gameId)) continue;
      const args = tok.args.map((a) => a.trim());
      const [, cls, name, prize, count] = args;
      const n = Number(count) || 1;
      // Five fields per Pokémon (dex, species, gender, level, held item); old entries lack the item.
      const stride = (args.length - 5) % 5 === 0 && args.length - 5 >= n * 5 ? 5 : 4;
      const mons = [];
      for (let k = 0; k < n; k++) {
        const species = plain(args[6 + k * stride]);
        const level = Number(plain(args[8 + k * stride]));
        if (species && level) mons.push([species, level]);
      }
      if (!mons.length) continue;
      const battle = plain(prize).match(/(Double|Multi) Battle/)?.[0];
      const t = withNotes({ name: `${plain(cls)} ${plain(name)}`.trim(), mons });
      if (battle) t.note = [battle, t.note].filter(Boolean).join(" · ");
      // A trainer known by class alone ("Aether Foundation Employee") is never a milestone's,
      // even when a milestone's name has the same last word ("Faba & Employee").
      if (!plain(name)) t.keep = true;
      trainers.push(t);
      continue;
    }
    if (tok.template === "party") {
      if (!partyGames(tok.named.game).includes(gameId)) continue;
      const cls = plain(tok.named.class);
      if (/Elite Four|Champion|Professor|Battle Legend/i.test(cls)) continue;
      const mons = [];
      for (let j = i + 1; j < toks.length && toks[j].template !== "party/end" && toks[j].template !== "party"; j++) {
        if (toks[j].template === "pokémon") mons.push([plain(toks[j].named.pokemon), Number(plain(toks[j].named.level))]);
      }
      const name = `${cls} ${plain(tok.named.name)}`.trim();
      // A team per starter: the first is enough.
      if (/PlayerChoice/i.test(tok.named.caption ?? "") && trainers.some((t) => t.name === name)) continue;
      if (mons.length && mons.every(([s, l]) => s && l)) trainers.push(withNotes({ name, mons }));
    }
  }
  return trainers;
}

// Items not picked up on the way: shops, trades, Pokémon holding them, random finds.
const NOT_ON_THE_WAY =
  /Held by|trad(e|ed|ing)\b|Poké Mart|\bbuy|purchase|\bsold\b|event|Sometimes found|smashed rocks|Random gift|\(daily\)|Festival Plaza|Poké Pelago|Island Scan|Mantine Surf|Battle Royal|Battle Tree|Battle Agency|Pokémon Bank|QR Scan/i;
const SKIP_ITEMS_SECTION =
  /Zygarde Cube|Totem Stickers|Fishing|ambush|smashed rocks|Café|Berry piles?$|Full games|Transferable|Exchange|BP Shop|Move Tutor|Battle Buffet|Poké Bean|Bonus with drink|Free sample|Fake items|Castle items|Poké Mart|Shop|Boutique|Salon/i;
const GAME_FLAG = { sun: "su", moon: "m" };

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
    if (!stack.some((h) => h.level === 2 && /^Items$/i.test(plain(h.heading)))) continue;
    if (stack.some((h) => SKIP_ITEMS_SECTION.test(plain(h.heading)))) continue;
    if (!/^yes$/i.test(tok.named[GAME_FLAG[gameId]] ?? "")) continue;
    const { sub, forGames } = context(stack);
    if (forGames && !forGames.includes(gameId)) continue; // the Special Demo's
    const where = plain(tok.args[1] ?? "");
    if (NOT_ON_THE_WAY.test(where)) continue;
    let name = plain(tok.args[0]).replace(/[()]/g, "");
    const display = tok.named.display ? plain(tok.named.display) : "";
    const machine = display.match(/^TM\d+ .+?(?=\s*×|$)/);
    if (machine) name = machine[0].replace(/[()]/g, "");
    else if (/^TM /.test(name)) continue; // a machine without its number: not expected
    if (!name || name === "None") continue;
    const hidden = /\(hidden\)/i.test(where);
    const gift = /^(From|Given|Received|Obtained)\b/i.test(where);
    items.push({ name, sub, ...(hidden ? { hidden: true } : {}), ...(gift ? { note: where.replace(/\s*\(.*?\)\s*/g, " ").trim() } : {}) });
  }
  return items;
}

/** Area-name matching as the main script does it, to tell when a part's name would land elsewhere. */
const key = (text) => text.replace(/é/g, "e").toLowerCase().replace(/[^a-z0-9]/g, "");
function landsElsewhere(areas, sub, areaName) {
  const k = key(sub);
  const target = key(areaName);
  for (const area of areas) {
    if (area.id === "starter") continue;
    const a = key(area.name);
    if (a === target) continue;
    const variants = [a, a.replace(/^sea/, ""), a.replace(/(city|town|island)$/, "")].filter((v) => v.length >= 4);
    if (variants.some((v) => k.startsWith(v))) return true;
  }
  return false;
}

export default function build(areas, gameId) {
  if (!PAGES.every(([title]) => existsSync(fileFor(title)))) return null;
  const species = new Set(JSON.parse(readFileSync("src/data/species.json", "utf8")));
  const maps = [];
  for (const [title, place] of PAGES) {
    const toks = tokens(JSON.parse(readFileSync(fileFor(title), "utf8")).parse.wikitext);
    const areaName = [place].flat().at(-1);
    const parts = new Map(); // a page's named parts, in order of first appearance
    const partOf = (sub) => {
      const id = sub ?? "";
      if (!parts.has(id)) {
        // A part's own name, unless it would match another area ("Hau'oli Outskirts" is Route 1's).
        const own = sub && !landsElsewhere(areas, sub, areaName);
        parts.set(id, { place: own ? [sub, areaName] : place, trainers: [], items: [], label: sub && !own ? sub : null });
      }
      return parts.get(id);
    };
    for (const { sub, ...t } of pageTrainers(toks, gameId)) {
      const part = partOf(sub);
      for (const [s] of t.mons) if (!species.has(s)) console.warn(`sun-moon: unknown species ${s} (${title})`);
      if (part.label) t.note = [part.label, t.note].filter(Boolean).join(" · ");
      part.trainers.push(t);
    }
    for (const { sub, ...item } of pageItems(toks, gameId)) partOf(sub).items.push(item);
    maps.push(...parts.values());
  }
  return maps.map(({ label, ...map }) => map);
}
