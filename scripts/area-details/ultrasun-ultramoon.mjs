// Ultra Sun and Ultra Moon: trainers and items by area, from Bulbapedia's location pages.
//
// There is no decompilation of the Gen 7 games, so this reads the wikitext of Bulbapedia's
// location pages (CC BY-NC-SA 2.5), kept in data-source/bulbapedia/usum/ as the MediaWiki API
// returns them (action=parse&prop=wikitext, one JSON file per page). Only facts are taken: who
// stands where, their Pokémon and levels, and the items lying around.
//
// A page's "Trainers" section has one part per game ("Pokémon Ultra Sun and Ultra Moon",
// "Pokémon Ultra Sun"...), split into places ("Hau'oli Outskirts") or conditions ("Post-game");
// regular trainers are {{trainerentry}} rows, notable ones a {{Party}} with {{Pokémon}} boxes.
// Its "Items" section lists {{Itemlist}} rows flagged by game (US=yes, UM=yes).

import { existsSync, readFileSync, readdirSync } from "node:fs";

export const games = ["ultrasun", "ultramoon"];

const DIR = "data-source/bulbapedia/usum/";
const VERSION_FLAG = { ultrasun: "US", ultramoon: "UM" };

/** "Hau'oli City", "Hau’oli City" → "hauolicity" */
const key = (text) => text.replace(/é/g, "e").toLowerCase().replace(/[^a-z0-9]/g, "");

// Pages that aren't areas of the encounter data, and the area they're shown with (on the way).
const PAGE_AREA = {
  "Iki Town": "Route 1",
  "Royal Avenue": "Route 6",
  "Hokulani Observatory": "Mount Hokulani",
  "Aether House": "Route 15",
  "Po Town": "Route 17",
  "Shady House": "Route 17",
  "Aether Paradise": "Route 17",
  "Hano Grand Resort": "Hano Beach",
  "Megalo Tower": "Ultra Megalopolis",
  "Altar of the Sunne": "Vast Poni Canyon",
  "Altar of the Moone": "Vast Poni Canyon",
  "Trainers' School (Alola)": "Trainers’ School",
};
// Pages left out: the League's trainers are all milestones.
const SKIP_PAGES = new Set(["Pokémon League (Alola)"]);

// ---------- Wikitext ----------

/** Splits text at top-level `sep` (outside {{ }} and [[ ]]). */
function splitTop(text, sep = "|") {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const two = text.slice(i, i + 2);
    if (two === "{{" || two === "[[") (depth++, i++);
    else if (two === "}}" || two === "]]") (depth--, i++);
    else if (depth === 0 && text[i] === sep) (parts.push(text.slice(start, i)), (start = i + 1));
  }
  parts.push(text.slice(start));
  return parts;
}

/**
 * The page as a list of headings ({ level, title }) and top-level templates
 * ({ name, positional: [...], named: {...} }), in order.
 */
function tokens(text) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    if ((i === 0 || text[i - 1] === "\n") && text[i] === "=") {
      const end = text.indexOf("\n", i);
      const line = text.slice(i, end < 0 ? text.length : end);
      const m = line.match(/^(={2,6})\s*(.*?)\s*\1\s*$/);
      if (m) {
        out.push({ level: m[1].length, title: m[2] });
        i += line.length;
        continue;
      }
    }
    if (text.startsWith("{{", i)) {
      let depth = 0;
      let j = i;
      for (; j < text.length; j++) {
        if (text.startsWith("{{", j)) (depth++, j++);
        else if (text.startsWith("}}", j) && (j++, --depth === 0)) break;
      }
      const body = text.slice(i + 2, j - 1);
      const [name, ...params] = splitTop(body);
      const positional = [];
      const named = {};
      for (const p of params) {
        const m = p.match(/^\s*([\w ]+?)\s*=([\s\S]*)$/);
        if (m) named[m[1]] = m[2].trim();
        else positional.push(p.trim());
      }
      out.push({ name: name.trim().toLowerCase(), positional, named });
      i = j + 1;
      continue;
    }
    i++;
  }
  return out;
}

/** Wiki markup → plain text: "{{color2|000|Hau}}" → "Hau", "[[Ikue Otani|Ikue]]" → "Ikue". */
function plain(text) {
  let t = text ?? "";
  for (let n = 0; n < 5; n++) {
    t = t
      .replace(/\{\{sup\/\d\|[^{}]*\}\}/g, "")
      .replace(/\{\{color2\|[^|{}]*\|([^|{}]*)(?:\|([^|{}]*))?\}\}/g, (_, a, b) => b ?? a)
      .replace(/\{\{(?:tc|p|pkmn|m|i|rt|isl|DL)\|([^{}]*)\}\}/gi, (_, a) => {
        const parts = a.split("|");
        return /^\{\{rt/i.test(_) ? `Route ${parts[0]}` : parts[parts.length - 1];
      })
      .replace(/\{\{tt\|([^|{}]*)\|[^{}]*\}\}/g, "$1")
      .replace(/\{\{[^{}]*\}\}/g, "");
  }
  return t
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/<small>[\s\S]*?<\/small>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/'''?/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The section of a page under "== title ==", up to the next level-2 heading. */
function section(text, title) {
  const m = text.match(new RegExp(`^==\\s*${title}\\s*==\\s*$`, "m"));
  if (!m) return "";
  const rest = text.slice(m.index + m[0].length);
  const end = rest.search(/^==[^=]/m);
  return end < 0 ? rest : rest.slice(0, end);
}

/** Which of the two games a heading names: ["ultrasun", "ultramoon"], one of them, [] (another game) or null (not a game). */
function headingGames(title) {
  const t = plain(title);
  if (/Ultra Sun and Ultra Moon/i.test(t)) return ["ultrasun", "ultramoon"];
  if (/^Pokémon Ultra Sun$/i.test(t)) return ["ultrasun"];
  if (/^Pokémon Ultra Moon$/i.test(t)) return ["ultramoon"];
  if (/^Pokémon (Sun|Moon)\b|Special Demo/i.test(t)) return [];
  return null;
}

/** Headings that tell when a battle happens rather than where. */
const CONDITION = /^(Post-game|After |Before |Grand trial|Festival battle|First (visit|battle)|During |Once |When |Requires )/i;
/** Headings for a part of the area that isn't worth naming. */
const PROPER = / proper$|^(Southern|Northern|Eastern|Western) half$/i;

// ---------- Trainers ----------

/** A {{trainerentry}}'s Pokémon: groups of national dex number, species, gender, level, item. */
function entryMons(fields) {
  const mons = [];
  for (let i = 0; i < fields.length; i++) {
    if (!/^\d{3,4}[A-Za-z]*$/.test(fields[i]) || !fields[i + 1] || /^\d/.test(fields[i + 1])) continue;
    const species = plain(fields[i + 1]);
    const level = fields.slice(i + 2, i + 4).find((f) => /^\d{1,3}$/.test(f));
    if (level) mons.push([species, Number(level)]);
    i += 3;
  }
  return mons;
}

function pageTrainers(text, gameId) {
  const groups = []; // { sub, note, trainers }
  let pageGames = ["ultrasun", "ultramoon"]; // pages without a game heading (Team Rocket's Castle) are USUM's only
  let h3 = { games: null, sub: null, note: null };
  let h4 = { games: null, sub: null, note: null, skip: false };
  let divNote = null;
  let party = null;
  const current = () => {
    const games3 = h3.games ?? pageGames;
    const active = (h4.games ?? games3).includes(gameId) && !h4.skip;
    return { active, sub: h4.sub ?? h3.sub, note: divNote ?? h4.note ?? h3.note };
  };
  const push = (trainer) => {
    const { sub, note } = current();
    const t = note ? { ...trainer, note } : trainer;
    const last = groups[groups.length - 1];
    if (last && last.sub === sub) last.trainers.push(t);
    else groups.push({ sub, trainers: [t] });
  };
  const describe = (title) => {
    const t = plain(title);
    if (CONDITION.test(t)) return { sub: null, note: t };
    if (PROPER.test(t)) return { sub: null, note: null };
    return { sub: t, note: null };
  };

  for (const tok of tokens(section(text, "Trainers"))) {
    if (tok.level === 3) {
      const g = headingGames(tok.title);
      if (g) h3 = { games: g, sub: null, note: null };
      else if (CONDITION.test(plain(tok.title))) h3 = { games: h3.games, sub: null, note: plain(tok.title) };
      else h3 = { games: h3.games, ...describe(tok.title) };
      h4 = { games: null, sub: null, note: null, skip: false };
      divNote = null;
      continue;
    }
    if (tok.level >= 4) {
      const g = headingGames(tok.title);
      const t = plain(tok.title);
      h4 = g ? { games: g, sub: null, note: null, skip: false } : { games: null, ...describe(tok.title), skip: /partner/i.test(t) };
      if (!g && /\bproper\b|half$/i.test(t)) h4.sub = null;
      divNote = null;
      continue;
    }
    if (!tok.name) continue;
    // A labelled divider ("After becoming Champion") holds for the rows after it, up to the next label.
    if (tok.name === "trainerheader" || tok.name === "trainerfooter") divNote = null;
    else if (tok.name === "trainerdiv") divNote = plain(tok.positional[1] ?? "") || divNote;
    else if (tok.name === "trainerentry") {
      if (!current().active) continue;
      // sprite, class, name, prize money, number of Pokémon, then the Pokémon
      const [, cls, person, , , ...rest] = tok.positional;
      const name = [plain(cls), plain(person)].filter(Boolean).join(" ");
      const mons = entryMons(rest);
      if (mons.length) push({ name, className: plain(cls).toUpperCase(), mons });
    } else if (tok.name === "party") {
      const game = tok.named.game ?? "";
      const inGame = /USUM/.test(game) || (game === VERSION_FLAG[gameId]);
      party = current().active && inGame && !/PlayerChoice/i.test(tok.named.caption ?? "")
        ? { name: [plain(tok.named.class), plain(tok.named.name)].filter(Boolean).join(" "), className: plain(tok.named.class).toUpperCase(), mons: [] }
        : null;
    } else if (tok.name === "pokémon" && party) {
      if (tok.named.pokemon && tok.named.level) party.mons.push([plain(tok.named.pokemon), Number(tok.named.level)]);
    } else if (tok.name === "party/end") {
      if (party?.mons.length) push(party);
      party = null;
    }
  }
  return groups;
}

// ---------- Items ----------

/** Sections of the items list that aren't items lying around. */
const NOT_ITEM_BALLS = /Zygarde|Fishing|smashed rocks|Caf[eé]|ambush|Berry (pile|tree)|Totem Sticker|Full games|Demo|Transferable|Free sample|Pokémon Center|Mart|Boutique|Salon|Shop|Stand|Trade|Festival|Battle (Tree|Royal|Agency)|Malasada|Gift/i;
/** A way of getting an item that isn't finding it. */
const GIVEN = /^(From|Given|Received|Random|Reward|Purchas|Bought|Sold|Trade|Win|Won|Obtain|Gift|Choose|Pick|Exchange|Sometimes|Dropped)\b|\bautomatically\b|,\s*from\b|\bfrom [A-Z][\w.' ]* (after|for|when|if|by|in exchange|upon)\b/i;

/** An item's name from its row: the display text when it's a plain link, else the name; TMs get their number. */
function itemRowName(name, display) {
  const n = name.trim();
  if (/^TM\b/.test(n)) {
    const number = display?.match(/\{\{TM\|(\d+)/)?.[1] ?? display?.match(/\bTM0*(\d+)\b/)?.[1];
    return number ? `TM${number.padStart(2, "0")}` : null;
  }
  const link = display?.match(/^\s*(?:\[\[(?:[^|\]]*\|)?([^\]]+)\]\]|\{\{i\|([^}]+)\}\})\s*(?:×\s*\d+)?\s*$/);
  return (link && (link[1] ?? link[2])) || n.replace(/ SM$/, "");
}

function pageItems(text, gameId) {
  const groups = []; // { sub, items }
  const stack = []; // headings: { level, sub, skip }
  for (const tok of tokens(section(text, "Items"))) {
    if (tok.level) {
      while (stack.length && stack[stack.length - 1].level >= tok.level) stack.pop();
      const t = plain(tok.title);
      const games = headingGames(tok.title);
      stack.push({
        level: tok.level,
        skip: NOT_ITEM_BALLS.test(t) || (games && !games.includes(gameId)),
        sub: games || CONDITION.test(t) || PROPER.test(t) ? null : t,
      });
      continue;
    }
    if (tok.name !== "itemlist" || stack.some((h) => h.skip)) continue;
    if (tok.named[VERSION_FLAG[gameId]] !== "yes") continue;
    const [rawName, description = ""] = tok.positional;
    if (!rawName || rawName === "None") continue;
    const name = itemRowName(rawName, tok.named.display);
    if (!name) continue;
    const ways = description.split(/\n\s*\*\s*/).map((w) => plain(w.replace(/^\s*\*\s*/, ""))).filter(Boolean);
    const sub = [...stack].reverse().find((h) => h.sub)?.sub ?? null;
    for (const way of ways) {
      if (GIVEN.test(way)) continue;
      const item = /\(hidden\)/i.test(way) ? { name, hidden: true } : { name };
      const last = groups[groups.length - 1];
      if (last && last.sub === sub) last.items.push(item);
      else groups.push({ sub, items: [item] });
    }
  }
  return groups;
}

// ---------- Places ----------

/**
 * The main script tries a sub-place's own name first, matching it to an area by prefix: a
 * sub-place that would land on another area ("Hau'oli Outskirts" → Hau'oli City) is noted on
 * its trainers instead.
 */
function makeMatcher(areas) {
  const exact = new Map();
  const prefixes = [];
  for (const area of areas) {
    if (area.id === "starter") continue;
    const k = key(area.name);
    exact.set(k, area);
    for (const v of new Set([k, k.replace(/^sea/, ""), k.replace(/(city|town|island)$/, "")])) if (v.length >= 4) prefixes.push([v, area]);
  }
  prefixes.sort((a, b) => b[0].length - a[0].length);
  return (place) => exact.get(key(place)) ?? prefixes.find(([v]) => key(place).startsWith(v))?.[1] ?? null;
}

export default function build(areas, gameId) {
  if (!existsSync(DIR)) return null;
  const pages = new Map();
  for (const file of readdirSync(DIR).filter((f) => f.endsWith(".json"))) {
    const { parse } = JSON.parse(readFileSync(DIR + file, "utf8"));
    // (Redirects give the same page twice: "Hau'oli Outskirts" is Route 1's.)
    if (parse && !SKIP_PAGES.has(parse.title)) pages.set(parse.title, parse.wikitext);
  }
  if (!pages.size) return null;

  const match = makeMatcher(areas);
  const areaByKey = new Map(areas.map((a) => [key(a.name), a]));
  const order = new Map(areas.map((a, i) => [a.id, i]));
  const areaOf = (title) => areaByKey.get(key(PAGE_AREA[title] ?? title.replace(/^Alola (?=Route)/, ""))) ?? null;
  // In route order: by area, the pages that aren't areas after the area's own, in PAGE_AREA's order.
  const rank = (title) => Object.keys(PAGE_AREA).indexOf(title);
  const titles = [...pages.keys()]
    .filter((t) => areaOf(t))
    .sort((a, b) => order.get(areaOf(a).id) - order.get(areaOf(b).id) || rank(a) - rank(b));

  const maps = [];
  for (const title of titles) {
    const area = areaOf(title);
    const pageSub = PAGE_AREA[title] && key(PAGE_AREA[title]) !== key(title) && title !== "Trainers' School (Alola)" ? title : null;
    const placeOf = (sub) => {
      const name = [pageSub, sub].filter(Boolean).join(": ") || null;
      if (!name) return { place: area.name };
      const hit = match(name);
      // Lands elsewhere, or on this area without its name: say where on the trainer instead.
      if (hit && (hit.id !== area.id || key(name) !== key(area.name))) return { place: area.name, note: name };
      return { place: [name, area.name] };
    };
    const text = pages.get(title);
    for (const group of pageTrainers(text, gameId)) {
      const { place, note } = placeOf(group.sub);
      const trainers = group.trainers.map((t) => (note ? { ...t, note: [note, t.note].filter(Boolean).join(", ") } : t));
      maps.push({ place, trainers, items: [] });
    }
    for (const group of pageItems(text, gameId)) {
      const { place, note } = placeOf(group.sub);
      maps.push({ place, trainers: [], items: note ? group.items.map((i) => ({ ...i, note })) : group.items });
    }
  }
  return maps;
}
