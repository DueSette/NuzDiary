// Omega Ruby and Alpha Sapphire: trainers and items by area, from Bulbapedia's Hoenn location
// pages (their wikitext, fetched through the MediaWiki API into data-source/bulbapedia/oras/,
// one <Page_title>.txt each). There is no Gen 6 decompilation; only facts are taken (who, which
// Pokémon at which level, where, which item).
//
// Each page's trainer tables ({{trainerentry}}) with `game=6` are the ORAS ones. Rematches (under
// a "Rematch" divider, or "After earning the … Badge") are left out, and so are the {{Party}}
// boxes, which hold the leaders, admins and rivals the roadmap shows as milestones. Items come from
// {{Itemlist}} rows marked OR=yes / AS=yes: the ones lying around, hidden ones, and gifts; not
// Berries growing in soft soil, rematch rewards or random daily gifts.
//
// Team Magma is Omega Ruby's and Team Aqua Alpha Sapphire's: sections headed "Pokémon Omega Ruby"
// or "Pokémon Alpha Sapphire", item rows marked for one game, and the teams' own trainers go to
// that game only.

import { existsSync, readFileSync } from "node:fs";

const DIR = "data-source/bulbapedia/oras/";

export const games = ["omegaruby", "alphasapphire"];

/**
 * The pages in story order: [page title, place]. A place is an area name, or [name to show, area
 * it goes with] for a place that isn't an area of the encounter data (most towns, the gyms, the
 * sea routes). Names are picked so the main script can't match them to the wrong area
 * ("Mauville …" would find Sea Mauville).
 */
const PAGES = [
  ["Littleroot Town", ["Littleroot Town", "Route 101"]],
  ["Hoenn Route 101", "Route 101"],
  ["Oldale Town", ["Oldale Town", "Route 103"]],
  ["Hoenn Route 103", "Route 103"],
  ["Hoenn Route 102", "Route 102"],
  ["Petalburg City", ["Petalburg City", "Route 102"]],
  ["Hoenn Route 104", "Route 104"],
  ["Petalburg Woods", "Petalburg Woods"],
  // (Its only ORAS trainers are the Delta Episode's grunts)
  ["Rustboro City", ["Rustboro City", "Petalburg Woods"], null, "Delta Episode"],
  ["Rustboro Gym", ["Rustboro Gym", "Petalburg Woods"]],
  ["Devon Corporation", ["Devon Corporation", "Petalburg Woods"]],
  ["Hoenn Route 116", "Route 116"],
  ["Rusturf Tunnel", "Rusturf Tunnel"],
  ["Dewford Town", ["Dewford Town", "Rusturf Tunnel"]],
  ["Dewford Gym", ["Dewford Gym", "Rusturf Tunnel"]],
  ["Granite Cave", "Granite Cave"],
  ["Hoenn Route 106", "Route 106"],
  ["Hoenn Route 105", "Route 105"],
  ["Hoenn Route 107", "Route 107"],
  ["Slateport City", "Slateport City"],
  ["Oceanic Museum", ["Oceanic Museum", "Slateport City"]],
  ["Hoenn Route 110", "Route 110"],
  ["Trick House", ["Trick House", "Route 110"]],
  // (Shown as "Mauville City" on Route 110, as for Ruby, Sapphire and Emerald)
  ["Mauville City", ["Mauville City", "Route 110"]],
  ["Mauville Gym", ["Mauville City", "Route 110"]],
  ["New Mauville", "New Mauville"],
  ["Hoenn Route 117", "Route 117"],
  ["Verdanturf Town", "Verdanturf Town"],
  ["Hoenn Route 111", "Route 111"],
  ["Hoenn Route 112", "Route 112"],
  ["Fiery Path", "Fiery Path"],
  ["Hoenn Route 113", "Route 113"],
  ["Fallarbor Town", "Fallarbor Town"],
  ["Hoenn Route 114", "Route 114"],
  ["Meteor Falls", "Meteor Falls"],
  ["Hoenn Route 115", "Route 115"],
  ["Mt. Chimney", ["Mt. Chimney", "Jagged Pass"]],
  ["Jagged Pass", "Jagged Pass"],
  ["Lavaridge Town", "Lavaridge Town"],
  ["Lavaridge Gym", ["Lavaridge Gym", "Lavaridge Town"]],
  ["Petalburg Gym", ["Petalburg Gym", "Lavaridge Town"]],
  ["Hoenn Route 108", "Route 108"],
  ["Hoenn Route 109", "Route 109"],
  ["Sea Mauville", "Sea Mauville"],
  ["Hoenn Route 118", "Route 118"],
  ["Southern Island", "Southern Island"],
  ["Hoenn Route 119", "Route 119"],
  ["Weather Institute", ["Weather Institute", "Route 119"]],
  ["Fortree City", ["Fortree City", "Route 119"]],
  ["Fortree Gym", ["Fortree Gym", "Route 119"]],
  ["Hoenn Route 120", "Route 120"],
  ["Scorched Slab", "Scorched Slab"],
  ["Hoenn Route 121", "Route 121"],
  ["Hoenn Safari Zone", "Safari Zone"],
  ["Hoenn Route 122", ["Route 122", "Mt. Pyre"]],
  ["Mt. Pyre", "Mt. Pyre"],
  ["Hoenn Route 123", "Route 123"],
  ["Lilycove City", "Lilycove City"],
  ["Team Magma Hideout", "Team Magma Hideout", "omegaruby"],
  ["Team Aqua Hideout", "Team Aqua Hideout", "alphasapphire"],
  ["Hoenn Route 124", ["Route 124", "Mossdeep City"]],
  ["Mossdeep City", "Mossdeep City"],
  ["Mossdeep Gym", ["Mossdeep Gym", "Mossdeep City"]],
  ["Mossdeep Space Center", "Mossdeep Space Center"],
  ["Hoenn Route 125", ["Route 125", "Shoal Cave"]],
  ["Shoal Cave", "Shoal Cave"],
  ["Hoenn Route 127", ["Route 127", "Seafloor Cavern"]],
  ["Hoenn Route 128", ["Route 128", "Seafloor Cavern"]],
  ["Seafloor Cavern", "Seafloor Cavern"],
  // Wallace's battle comes after the Seafloor Cavern on the roadmap
  ["Hoenn Route 126", ["Route 126", "Seafloor Cavern"]],
  ["Sootopolis City", ["Sootopolis City", "Seafloor Cavern"]],
  ["Sootopolis Gym", ["Sootopolis Gym", "Seafloor Cavern"]],
  ["Cave of Origin", "Cave of Origin"],
  ["Sky Pillar", "Sky Pillar"],
  ["Hoenn Route 129", ["Route 129", "Sky Pillar"]],
  ["Hoenn Route 130", ["Route 130", "Sky Pillar"]],
  ["Hoenn Route 131", ["Route 131", "Sky Pillar"]],
  ["Pacifidlog Town", ["Pacifidlog Town", "Sky Pillar"]],
  ["Hoenn Route 132", ["Route 132", "Sky Pillar"]],
  ["Hoenn Route 133", ["Route 133", "Sky Pillar"]],
  ["Hoenn Route 134", ["Route 134", "Sky Pillar"]],
  ["Sealed Chamber", ["Sealed Chamber", "Sky Pillar"]],
  ["Ever Grande City", ["Ever Grande City", "Victory Road"]],
  ["Victory Road (Hoenn)", "Victory Road"],
  ["Pokémon League (Hoenn)", ["Pokémon League", "Victory Road"]],
  ["Battle Resort", "Battle Resort"],
  ["Desert Ruins", "Desert Ruins"],
  ["Island Cave", "Island Cave"],
  ["Ancient Tomb", "Ancient Tomb"],
];

const fileFor = (title) => `${DIR}${title.replace(/[^\w.()é-]+/g, "_")}.txt`;

// ---------- Wikitext ----------

/** A template's parameters, split at its top-level "|" (not those of nested templates or links). */
function splitParams(body) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < body.length; i++) {
    const two = body.slice(i, i + 2);
    if (two === "{{" || two === "[[") {
      depth++;
      current += two;
      i++;
    } else if ((two === "}}" || two === "]]") && depth > 0) {
      depth--;
      current += two;
      i++;
    } else if (body[i] === "|" && depth === 0) {
      parts.push(current);
      current = "";
    } else current += body[i];
  }
  parts.push(current);
  return parts;
}

/** Every top-level {{name ...}} in the text, in order, with where it starts: [{ name, params, at }] */
function templates(text) {
  const found = [];
  for (let i = text.indexOf("{{"); i !== -1; i = text.indexOf("{{", i)) {
    let depth = 0;
    let j = i;
    for (; j < text.length; j++) {
      if (text.startsWith("{{", j)) depth++, j++;
      else if (text.startsWith("}}", j)) {
        depth--;
        j++;
        if (depth === 0) break;
      }
    }
    const params = splitParams(text.slice(i + 2, j - 1));
    found.push({ name: params[0].trim().toLowerCase(), params: params.slice(1), at: i });
    i = j + 1;
  }
  return found;
}

/** Wikitext → plain text: "[[TM049|TM49]]" → "TM49", "{{m|Surf}}" → "Surf", "{{tt|30|…}}" → "30" */
function plain(text) {
  let t = text.replace(/<br\s*\/?>[\s\S]*$/, "").replace(/<[^>]+>/g, "");
  for (let i = 0; i < 5; i++) {
    t = t
      .replace(/\{\{tt\|([^|{}]*)\|[^{}]*\}\}/gi, "$1")
      .replace(/\{\{(?:color2?|colorlink)\|[^|{}]*\|(?:[^|{}]*\|)?([^|{}]*)\}\}/gi, "$1")
      .replace(/\{\{(?:PK|MN)\}\}/g, (m) => (m === "{{PK}}" ? "PK" : "MN"))
      .replace(/\{\{[a-z0-9]+\|([^|{}]*)(?:\|[^{}]*)?\}\}/gi, "$1")
      .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1");
  }
  return t.replace(/'''?/g, "").replace(/\s+/g, " ").trim();
}

// ---------- Pages ----------

/** The headers above each point of the page: (position) → header texts, outermost first. */
function headerChain(text) {
  const heads = [...text.matchAll(/^(=+)\s*(.*?)\s*=+\s*$/gm)].map((m) => ({ at: m.index, level: m[1].length, text: m[2] }));
  return (at) => {
    const chain = [];
    for (const h of heads) {
      if (h.at > at) break;
      while (chain.length && chain[chain.length - 1].level >= h.level) chain.pop();
      chain.push(h);
    }
    return chain.map((h) => h.text);
  };
}

/** "omegaruby", "alphasapphire" or null (both), from the headers a table sits under. */
function versionOf(chain) {
  for (const h of [...chain].reverse()) {
    const or = /Omega Ruby/.test(h);
    const as = /Alpha Sapphire/.test(h);
    if (or && !as) return "omegaruby";
    if (as && !or) return "alphasapphire";
  }
  return null;
}

function pageTrainers(text, gameId, speciesNames, warn, note) {
  const chainAt = headerChain(text);
  const trainers = [];
  let rematch = false;
  for (const t of templates(text)) {
    if (t.name === "trainerheader" || t.name === "trainerfooter") rematch = false;
    if (t.name === "trainerdiv") {
      const label = plain(t.params[1] ?? "");
      if (/rematch/i.test(label)) rematch = true;
      else if (label) rematch = false;
    }
    if (t.name !== "trainerentry") continue;
    const named = Object.fromEntries(t.params.filter((p) => /^\s*\w+\s*=/.test(p)).map((p) => p.split("=").map((s) => s.trim())));
    if (named.game !== "6" || rematch) continue;
    const pos = t.params.filter((p) => !/^\s*\w+\s*=/.test(p));
    // image, class, name, prize<br><small>note</small>, number of Pokémon, then 5 per Pokémon
    const [, rawClass, rawName, prize, count] = pos;
    if (/After (earning|entering)/i.test(prize) || /rematch/i.test(rawName)) continue;
    // "Swimmer ♀" → "Swimmer"
    const cls = plain(rawClass).replace(/\s*[♂♀]$/, "");
    // A trainer of one game only: "Collector Hector{{sup/6|OR}}", or under that game's header
    const sup = rawName.match(/\{\{sup\/6\|(OR|AS)\}\}/)?.[1];
    const version =
      { OR: "omegaruby", AS: "alphasapphire" }[sup] ??
      versionOf(chainAt(t.at)) ??
      (/Magma/.test(cls) ? "omegaruby" : /Aqua/.test(cls) ? "alphasapphire" : null);
    if (version && version !== gameId) continue;
    const mons = [];
    for (let i = 0; i < Number(count); i++) {
      const [, species, , level] = pos.slice(5 + i * 5, 10 + i * 5).map((s) => plain(s ?? ""));
      if (!speciesNames.has(species)) warn(`unknown species "${species}"`);
      mons.push([species, Number(level.match(/\d+/)?.[0])]);
    }
    if (!mons.length) continue;
    const name = plain(rawName.replace(/\{\{sup\/6\|[^}]*\}\}/g, ""));
    const label = name ? `${cls} ${name}` : cls;
    // The Battle Resort's trainers have a team for each day of the week: the first is kept
    if (name && trainers.some((x) => x.name === label)) {
      const first = trainers.find((x) => x.name === label);
      first.note = "Team changes by day";
      continue;
    }
    trainers.push({ name: label, mons, ...(note ? { note } : {}) });
  }
  return trainers;
}

/** Items not to list: Berries growing in soft soil, rewards by chance, shops, daily gifts... */
const NOT_AN_ITEM =
  /soft soil|Berry tree|chance|random|rematch|once (a|per) day|every day|daily|dotw|purchase|buy|bought|sold|exchange|trade|lottery|pdollar|Pokémon Contest|Super Contest|in (their|the player's) party|showing|Affection|Ribbon|Decoration/i;
/** Given by someone, not lying around: "from the Beauty behind the counter", "a gift from Wattson" */
const GIFT = /\b(gift|received|obtained|given)\b|\bfrom (the|a|an|his|her|[A-Z][\w.]*)\b/i;
const NOT_GIFT = /\b(accessed|reached|exit|entrance|side|north|south|east|west) (from|via)\b|\bfrom (the )?(north|south|east|west|Route|Petalburg|Rustboro|Slateport|Mauville|Lilycove|Mossdeep|Sootopolis)\b/i;

function pageItems(text, gameId) {
  const flag = gameId === "omegaruby" ? "OR" : "AS";
  const chainAt = headerChain(text);
  const items = [];
  for (const t of templates(text)) {
    if (t.name !== "itemlist") continue;
    // (A section of gifts picked at random: "Random Berries")
    if (/random/i.test(chainAt(t.at).at(-1) ?? "")) continue;
    const named = Object.fromEntries(t.params.filter((p) => /^\s*\w+\s*=/.test(p)).map((p) => [p.split("=")[0].trim(), p.slice(p.indexOf("=") + 1).trim()]));
    if (named[flag] !== "yes") continue;
    const pos = t.params.filter((p) => !/^\s*\w+\s*=/.test(p));
    const where = plain(pos[1] ?? "");
    if (NOT_AN_ITEM.test(where) || NOT_AN_ITEM.test(pos[1] ?? "") || NOT_AN_ITEM.test(named.display ?? "")) continue;
    // "Old Rod VI", "Dowsing Machine ORAS" (the icon's name) → "Old Rod"
    let name = plain(pos[0].replace(/\{\{[\s\S]*$/, "")).replace(/\s+(I{1,3}|IV|VI{0,3}|ORAS|XY|RSE)$/, "");
    // TMs and HMs: "[[TM049|TM49]] (…)" or "{{TM|48|Round}}" → "TM49" (the main script adds the move)
    const display = named.display ?? "";
    const machine = display.match(/\[\[(?:TM|HM)\d+\|((?:TM|HM)\d+)\]\]/)?.[1] ?? display.match(/\{\{(TM|HM)\|(\d+)/)?.slice(1).join("");
    if (machine) name = machine.replace(/^(TM|HM)0*(\d\d)$/, "$1$2");
    else if (/^(TM|HM) /.test(name)) continue; // a TM without its number
    // (Dolls are decorations)
    if (!name || /^none$|\bDoll$/i.test(name)) continue;
    const item = { name };
    if (/\(hidden\)/i.test(where)) item.hidden = true;
    else if (GIFT.test(where) && !NOT_GIFT.test(where)) item.note = "Gift";
    items.push(item);
  }
  return items;
}

export default function build(areas, gameId) {
  if (!existsSync(fileFor("Hoenn Route 101"))) return null;
  const speciesNames = new Set(JSON.parse(readFileSync("src/data/species.json", "utf8")));
  const maps = [];
  for (const [title, place, only, note] of PAGES) {
    if (only && only !== gameId) continue;
    if (!existsSync(fileFor(title))) {
      console.warn(`${gameId}: no page for ${title} in ${DIR}`);
      continue;
    }
    const text = readFileSync(fileFor(title), "utf8");
    const warn = (message) => console.warn(`${gameId}, ${title}: ${message}`);
    maps.push({ place, trainers: pageTrainers(text, gameId, speciesNames, warn, note), items: pageItems(text, gameId) });
  }
  return maps;
}
