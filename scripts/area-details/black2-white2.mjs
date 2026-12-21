// Black 2 and White 2's regular trainers and items, for the roadmap, from Bulbapedia's location
// pages: their wikitext, saved by the MediaWiki API (action=parse&prop=wikitext) as
// data-source/bulbapedia/b2w2/<page title>.json. Only facts are taken: who stands where, their
// Pokémon and levels (Normal Mode's), and the items lying around.
//
// A page covers both Black/White and Black 2/White 2: a trainer is Black 2/White 2's when its
// sprite is ("Spr B2W2 ..."), an item when the list marks it B2=yes or W2=yes. The trainers
// shown in a "Party" box are the important battles, which the roadmap's milestones already show.

import { existsSync, readFileSync } from "node:fs";

const DIR = "data-source/bulbapedia/b2w2/";
const SPECIES = new Set(JSON.parse(readFileSync("src/data/species.json", "utf8")));

/**
 * The pages in story order, and where their trainers and items go: an area of the encounter
 * data, or [the place, the area to show it with] for a place without wild Pokémon (a gym goes
 * with the area its leader's milestone comes after).
 */
const PAGES = [
  ["Aspertia City", "Aspertia City"],
  ["Unova Route 19", "Route 19"],
  ["Floccesy Town", "Floccesy Town"],
  ["Unova Route 20", "Route 20"],
  ["Floccesy Ranch", "Floccesy Ranch"],
  ["Aspertia Gym", ["Aspertia Gym", "Floccesy Ranch"]],
  ["Virbank City", "Virbank City"],
  ["Virbank Complex", "Virbank Complex"],
  ["Virbank Gym", ["Virbank Gym", "Virbank City"]],
  ["Castelia City", "Castelia City"],
  ["Liberty Garden", ["Liberty Garden", "Castelia City"]],
  ["Castelia Sewers", "Castelia Sewers"],
  ["Castelia Gym", ["Castelia Gym", "Castelia City"]],
  ["Relic Passage", "Relic Passage"],
  ["Unova Route 4", "Route 4"],
  ["Desert Resort", "Desert Resort"],
  ["Relic Castle", "Relic Castle"],
  ["Nimbasa City", ["Nimbasa City", "Relic Castle"]],
  ["Nimbasa Gym", ["Nimbasa Gym", "Relic Castle"]],
  ["Unova Route 16", "Route 16"],
  ["Lostlorn Forest", "Lostlorn Forest"],
  ["Unova Route 5", "Route 5"],
  ["Driftveil Drawbridge", "Driftveil Drawbridge"],
  ["Driftveil Gym", ["Driftveil Gym", "Driftveil Drawbridge"]],
  ["Driftveil City", "Driftveil City"],
  ["Plasma Frigate", null], // see frigatePlace
  ["Unova Route 6", "Route 6"],
  ["Clay Tunnel", "Clay Tunnel"],
  ["Chargestone Cave", "Chargestone Cave"],
  ["Mistralton City", ["Mistralton City", "Mistralton Cave"]],
  ["Mistralton Gym", ["Mistralton Gym", "Mistralton Cave"]],
  ["Mistralton Cave", "Mistralton Cave"],
  ["Unova Route 7", "Route 7"],
  ["Celestial Tower", "Celestial Tower"],
  ["Twist Mountain", "Twist Mountain"],
  ["Reversal Mountain", "Reversal Mountain"],
  ["Lentimas Town", ["Lentimas Town", "Reversal Mountain"]],
  ["Strange House", "Strange House"],
  ["Undella Town", "Undella Town"],
  ["Undella Bay", "Undella Bay"],
  ["Abyssal Ruins", ["Abyssal Ruins", "Undella Bay"]],
  ["Unova Route 14", "Route 14"],
  ["Abundant Shrine", "Abundant Shrine"],
  ["Unova Route 13", "Route 13"],
  ["Lacunosa Town", ["Lacunosa Town", "Route 13"]],
  ["Unova Route 12", "Route 12"],
  ["Village Bridge", "Village Bridge"],
  ["Unova Route 11", "Route 11"],
  ["Opelucid City", ["Opelucid City", "Route 9"]],
  ["Opelucid Gym", ["Opelucid Gym", "Route 9"]],
  ["Unova Route 9", "Route 9"],
  ["Humilau City", "Humilau City"],
  ["Humilau Gym", ["Humilau Gym", "Humilau City"]],
  ["Unova Route 22", "Route 22"],
  ["Unova Route 21", "Route 21"],
  ["Seaside Cave", "Seaside Cave"],
  ["Giant Chasm", "Giant Chasm"],
  ["Unova Route 23", "Route 23"],
  ["Victory Road (Black 2 and White 2)", "Victory Road"],
  ["Pokémon League (Unova)", ["Pokémon League", "Victory Road"]],
  // After the Hall of Fame
  ["Unova Route 15", "Route 15"],
  ["Marvelous Bridge", "Marvelous Bridge"],
  ["Nuvema Town", ["Nuvema Town", "Route 1"]],
  ["Unova Route 1", "Route 1"],
  ["Accumula Town", ["Accumula Town", "Route 2"]],
  ["Unova Route 2", "Route 2"],
  ["Striaton City", "Striaton City"],
  ["Unova Route 3", "Route 3"],
  ["Dreamyard", "Dreamyard"],
  ["Wellspring Cave", "Wellspring Cave"],
  ["Pinwheel Forest", "Pinwheel Forest"],
  ["Skyarrow Bridge", ["Skyarrow Bridge", "Pinwheel Forest"]],
  ["Nacrene City", "Nacrene City"],
  ["Icirrus City", "Icirrus City"],
  ["Dragonspiral Tower", "Dragonspiral Tower"],
  ["Moor of Icirrus", "Moor of Icirrus"],
  ["Unova Route 8", "Route 8"],
  ["Underground Ruins", "Underground Ruins"],
  ["Unova Route 17", "Route 17"],
  ["Unova Route 18", "Route 18"],
  ["P2 Laboratory", "P2 Laboratory"],
  ["Nature Preserve", "Nature Sanctuary"],
];

/** The Plasma Frigate is fought on three times: at the PWT dock, off Route 21 and at the Giant Chasm. */
function frigatePlace(heading, itemText) {
  if (heading) {
    if (/Tournament/.test(heading)) return ["Plasma Frigate", "Driftveil City"];
    if (/Giant Chasm/.test(heading)) return ["Plasma Frigate", "Giant Chasm"];
    if (/P2 Lab/.test(heading)) return ["Plasma Frigate", "P2 Laboratory"];
    return ["Plasma Frigate", "Seaside Cave"];
  }
  // Items: B2F is only reached on the last visit; the Helm's Master Ball is post-game
  if (/post-game|P2 Lab/i.test(itemText)) return ["Plasma Frigate", "P2 Laboratory"];
  return ["Plasma Frigate", /B2F/.test(itemText) ? "Giant Chasm" : "Seaside Cave"];
}

/** Headings inside a page that are a place worth naming (otherwise the page's place is used) */
const SUB_PLACES = /^(Battle Company|Back alley|Rondez-View Ferris Wheel|Trainers' School)$/;

/** Items not picked up on the way: bought, held by wild or traded Pokémon, found in dust clouds... */
const NOT_ON_THE_WAY =
  /\b(buy|buyable|bought|purchase|sold|Mart|shop|vending|trade|traded|exchange|Bargain|Held by|start of the game|Dust cloud|Phenomenon|Shaking|Rustling|Rippling|Hidden Grotto|Join Avenue|Pokéstar)\b/i;
/** Key items and the like, not worth listing */
const KEY_ITEMS =
  /^(None|Xtransceiver|Pal Pad|Running Shoes|Town Map|C-Gear|Medal Box|Vs\. Recorder|Bicycle|Dowsing|Super Rod|Prop Case|Plasma Card|Pokédex|Unova Link|Colress MCHN|DNA Splicers|Reveal Glass|Gracidea|Permit|Lock Capsule|Oval Charm|Shiny Charm|Dropped Item|Liberty Pass|Grubby Hanky|Key to Room|Dark Stone|Light Stone|Pass Orb|Poké Toy)|Mail$/;

// ---------- Wikitext ----------

/** The template starting at `from` ("{{...}}", nested ones included), or null if unclosed */
function templateAt(text, from) {
  let depth = 0;
  for (let i = from; i < text.length - 1; i++) {
    if (text[i] === "{" && text[i + 1] === "{") (depth++, i++);
    else if (text[i] === "}" && text[i + 1] === "}") {
      depth--;
      i++;
      if (depth === 0) return text.slice(from, i + 1);
    }
  }
  return null;
}

/** A template's parameters, split on the "|" that aren't inside a nested template or link */
function params(template) {
  const inner = template.slice(2, -2);
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < inner.length; i++) {
    const two = inner.slice(i, i + 2);
    if (two === "{{" || two === "[[") (depth++, i++);
    else if (two === "}}" || two === "]]") (depth--, i++);
    else if (inner[i] === "|" && depth === 0) {
      parts.push(inner.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(inner.slice(start));
  const positional = [];
  const named = {};
  for (const part of parts.slice(1)) {
    const m = part.match(/^\s*([\w/]+)\s*=([^]*)$/);
    if (m) named[m[1]] = m[2].trim();
    else positional.push(part);
  }
  return { name: parts[0].trim(), positional, named };
}

/** Wikitext → plain text: "{{tt|16|14 in Easy Mode}}" → "16", "[[Ricky|Bryce]]" → "Bryce", "{{p|Zubat}}" → "Zubat" */
function plain(text) {
  let out = text.replace(/<!--[^]*?-->/g, "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "");
  for (let guard = 0; guard < 10 && /\{\{|\[\[/.test(out); guard++) {
    out = out
      .replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, "$1")
      .replace(/\{\{(?:sup|color|tt\*)[^{}]*\}\}/gi, "")
      .replace(/\{\{color2\|[^{}|]*\|([^{}|]*)(?:\|([^{}|]*))?\}\}/gi, (_, a, b) => b ?? a)
      .replace(/\{\{(?:TM|HM)\|(\d+)(?:\|[^{}]*)?\}\}/g, (m) => m.match(/^\{\{(TM|HM)/)[1] + m.match(/\|(\d+)/)[1])
      .replace(/\{\{(?:tt|un|p|m|i|tc|t|pkmn|player|rt|ka|DL|game|m2)\|?([^{}|]*)(?:\|[^{}]*)?\}\}/gi, (_, a) => a || "")
      .replace(/\{\{player\}\}/gi, "the player")
      .replace(/\{\{[^{}]*\}\}/g, "");
  }
  return out.replace(/'''?/g, "").replace(/\s+/g, " ").trim();
}

/** "Clerk ♂" → "Clerk" */
const trainerClass = (text) => plain(text).replace(/\s*[♂♀]\s*/g, " ").trim();

/** A species as the page writes it ("Basculin", "Nidoran♀") → the app's name */
function species(raw) {
  const name = plain(raw).replace(/♀/g, " f").replace(/♂/g, " m").trim();
  const found = [name, name.replace(/ [fm]$/, (s) => (s === " f" ? "♀" : "♂")), name.split("-")[0]].find((n) => SPECIES.has(n));
  if (!found) {
    // e.g. "Nidoran f" → "Nidoran♀"
    const alt = [...SPECIES].find((s) => s.replace(/[^a-z]/gi, "").toLowerCase() === name.replace(/[^a-z]/gi, "").toLowerCase());
    if (alt) return alt;
    console.warn(`  black2-white2: unknown Pokémon "${raw}"`);
    return null;
  }
  return found;
}

/** "{{Trainerentry|sprite|class|name|prize|count|ndex|species|gender|level|item|...}}" → a trainer */
function readTrainer(template) {
  const { positional } = params(template);
  const [, cls, name, , count] = positional;
  const n = Number(plain(count ?? ""));
  if (!n) return null;
  const mons = [];
  for (let i = 0; i < n; i++) {
    const [, sp, , level] = positional.slice(5 + i * 5, 10 + i * 5);
    const s = sp && species(sp);
    const lv = Number(plain(level ?? "").match(/\d+/)?.[0]);
    if (s && lv) mons.push([s, lv]);
  }
  const person = plain(name ?? "").replace(/\*/g, "").trim();
  return { name: [trainerClass(cls ?? ""), person].filter(Boolean).join(" "), mons };
}

// ---------- A page ----------

/** What a divider or heading says about the trainers after it */
function condition(label) {
  const text = plain(label);
  if (/^Black 2$|^Pokémon Black 2$/.test(text) || /\{\{sup\/5\|B2\}\}/.test(label)) return { version: "black2" };
  if (/^White 2$|^Pokémon White 2$/.test(text) || /\{\{sup\/5\|W2\}\}/.test(label)) return { version: "white2" };
  if (/^Post.?Hall of Fame|After defeating Ghetsis/i.test(text)) return { note: "Post-game" };
  if (/Cheren joins/i.test(text)) return { note: "With Cheren" };
  if (/Cheren leaves|^Pre.?Hall of Fame/i.test(text)) return {};
  if (/^(Requires|After|Before|Accessible|Autumn|Spring|Winter|Non-winter)/i.test(text)) return { note: text.replace(/;.*$/, "") };
  return {};
}

function readPage(title, target, gameId) {
  const file = `${DIR}${title}.json`;
  if (!existsSync(file)) return [];
  const text = JSON.parse(readFileSync(file, "utf8")).parse.wikitext;
  const maps = [];
  const emit = (place, trainers, items) => {
    const last = maps.at(-1);
    if (last && JSON.stringify(last.place) === JSON.stringify(place)) {
      last.trainers.push(...trainers);
      last.items.push(...items);
    } else maps.push({ place, trainers, items });
  };
  const placeOf = (sub) => {
    if (!sub) return target;
    return Array.isArray(target) ? [sub, target[1]] : [sub, target];
  };

  // Headings (by level), the current divider's condition, and the starter a team is for
  const headings = [];
  let divider = {};
  let starter = null;
  let i = 0;
  while (i < text.length) {
    const lineEnd = text.indexOf("\n", i) === -1 ? text.length : text.indexOf("\n", i);
    const line = text.slice(i, lineEnd);
    const heading = line.match(/^(=+)\s*(.*?)\s*=+\s*$/);
    if (heading) {
      headings[heading[1].length] = heading[2];
      headings.length = heading[1].length + 1;
      divider = {};
      starter = null;
      i = lineEnd + 1;
      continue;
    }
    const msp = line.match(/^\{\{MSP\/3\|\d+\|([^}|]+)\}\}\s*If the/);
    if (msp) starter = msp[1];
    if (/^\{\{[Tt]rainerheader/.test(line)) divider = {};
    const div = line.match(/^\{\{[Tt]rainerdiv\|[^|}]*\|(.+)\}\}\s*$/);
    if (div) divider = condition(div[1]);

    const isTrainer = /^\{\{[Tt]rainerentry\|/.test(line);
    const isItem = /^\{\{Itemlist\|/.test(line);
    if (!isTrainer && !isItem) {
      i = lineEnd + 1;
      continue;
    }
    const template = templateAt(text, i);
    if (!template) break;
    i += template.length;
    const shown = headings.filter(Boolean);
    const conditions = [...shown.map(condition), divider];
    const version = conditions.map((c) => c.version).filter(Boolean).pop();
    if (version && version !== gameId) continue;

    if (isTrainer) {
      // Black/White's trainers on a page shared with Black 2/White 2, and the Royal Unova's
      if (!/^\{\{[Tt]rainerentry\|\s*Spr B2W2/.test(template)) continue;
      // (P2 Laboratory's "Event" trainer only battles in a distribution event)
      if (shown.some((h) => /^Event$/.test(h))) continue;
      const trainer = readTrainer(template);
      if (!trainer?.mons.length) continue;
      const notes = [...new Set(conditions.map((c) => c.note).filter(Boolean))];
      if (starter) notes.push(`If you chose ${starter}`);
      if (/Optional; battled only if spoken to/.test(template)) notes.push("Optional");
      if (notes.length) trainer.note = notes.join(" · ");
      const sub = shown.map((h) => plain(h)).filter((h) => SUB_PLACES.test(h)).pop();
      const place = title === "Plasma Frigate" ? frigatePlace(shown.join(" ")) : placeOf(sub);
      emit(place, [trainer], []);
    } else {
      const { positional, named } = params(template);
      const b2 = named.B2 === "yes";
      const w2 = named.W2 === "yes";
      if (!b2 && !w2) continue;
      if (!(gameId === "black2" ? b2 : w2)) continue;
      const display = named.display ? plain(named.display).replace(/\s*×\s*\d+$/, "") : "";
      const name = /^(TM|HM)\d+/.test(display) ? display.match(/^(TM|HM)\d+/)[0] : plain(positional[0] ?? "");
      if (!name || KEY_ITEMS.test(name)) continue;
      const rawWhere = positional[1] ?? "";
      // One item per bullet ("*North of Youngster Terrell", "*In a rock (hidden)")
      const spots = rawWhere.includes("\n*") || rawWhere.trim().startsWith("*")
        ? rawWhere.split(/\n\*|^\s*\*/).map((s) => s.trim()).filter(Boolean)
        : [rawWhere];
      for (const spot of spots) {
        const where = plain(spot);
        if (NOT_ON_THE_WAY.test(where)) continue;
        const hidden = /\(hidden\)/i.test(where);
        const gift = !hidden && /\b(receive|received|given|gift|reward|after defeating|from)\b/i.test(where);
        const item = { name, ...(hidden ? { hidden: true } : {}), ...(gift ? { note: "Gift" } : {}) };
        if (/post-?game|after (entering|the) Hall of Fame/i.test(where)) item.note = [item.note, "Post-game"].filter(Boolean).join(" · ");
        const place = title === "Plasma Frigate" ? frigatePlace(null, where) : target;
        emit(place, [], [item]);
      }
    }
  }
  return maps;
}

export const games = ["black2", "white2"];

export default function build(areas, gameId) {
  if (!existsSync(DIR) || !existsSync(`${DIR}Unova Route 20.json`)) return null;
  const names = new Set(areas.map((a) => a.name));
  for (const [, target] of PAGES) {
    const area = Array.isArray(target) ? target[1] : target;
    if (target && !names.has(area)) console.warn(`  ${gameId}: no area "${area}"`);
  }
  return PAGES.flatMap(([title, target]) => readPage(title, target, gameId));
}
