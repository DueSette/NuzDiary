// Reads a Serebii Pokéarth location page (see download-serebii.mjs) for its trainers and items,
// for build-area-details.mjs.
//
// A page reads top to bottom as headings (bold underlined text) and tables:
//   - a part of the place ("Main Area", "Hau'oli Outskirts", "Trainer School");
//   - a section ("Wild Pokémon", "Trainers", "Items - Black & White", "Shops - Sun & Moon");
//   - which games the next tables are for ("Black 2 & White 2", "Ultra Sun / Ultra Moon");
//   - trainer tables (class "trainer": name, species, then levels) and item tables
//     (Item / Method columns, the method sometimes with a note: "Gift <i>Gift from Ranger</i>").
// Only facts are kept: who stands where with which Pokémon at what level, and which items lie
// where and how you get them.

/** HTML text → plain text */
const text = (html) =>
  html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&eacute;/g, "é")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#?\w+;/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Section headings, by how they start */
const SECTION = /^(Wild Pok|Trainers|Items|Shops?|Hidden Grotto|Interact|Gift|Pokémon|Move Tutor|Berry|Rematch|Swarm|Horde)/i;

/** "Black 2 & White 2", "Sun / Moon", "Items - Ultra Sun & Ultra Moon" → the game ids */
export function gamesIn(heading) {
  const h = heading.replace(/^(Items|Shops?|Trainers)\s*-\s*/i, "").toLowerCase();
  const games = [];
  const has = (re) => re.test(h);
  if (has(/ultra sun|usum/)) games.push("ultrasun", "ultramoon");
  else if (has(/\bsun\b|\bs\/m\b/)) games.push("sun", "moon");
  if (has(/black 2|white 2|b2w2|b2\/w2/)) games.push("black2", "white2");
  else if (has(/black|white|\bb\/w\b/)) games.push("black", "white");
  if (has(/omega ruby|alpha sapphire|oras/)) games.push("omegaruby", "alphasapphire");
  if (has(/^x\b|\bx\s*[&/]\s*y\b|\bx\/y\b/)) games.push("x", "y");
  if (has(/diamond|pearl|\bd\/p\b|\bdp\b|dppt/)) games.push("diamond", "pearl");
  if (has(/platinum|\bpt\b|dppt/)) games.push("platinum");
  return games;
}

/** The location's name, from the page's own entry in its location menu */
function titleOf(html, path) {
  const file = path.split("/").pop();
  const option = [...html.matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g)].find((m) => m[1].endsWith("/" + file));
  return option ? text(option[2]) : text(html.match(/<title>([^<]+)<\/title>/)?.[1] ?? "").split(" - ")[0];
}

/** "Swoobat ♀" → "Swoobat" */
const species = (cell) => text(cell).replace(/\s*[♀♂]$/, "").trim();

/**
 * Trainers and items on a page: { title, trainers: [{ place, games, name, mons }], items:
 * [{ place, games, name, method, note }], neighbors: [place names] }. `place` is the part of the place, or null for the
 * main area; `games` is null when the page doesn't say (then it's every game of the region).
 */
export function readSerebiiPage(html, path) {
  const main = html.slice(html.indexOf("<main"), html.indexOf("</main>") > 0 ? html.indexOf("</main>") : undefined);
  const title = titleOf(html, path);
  const trainers = [];
  const items = [];
  let place = null;
  let section = null;
  let games = null;
  // Headings and tables in page order; each table runs to the next one (trainer tables nest a
  // small table of their own, so their end can't be found by matching "</table>")
  // Headings are bold underlined text (newer pages) or <h2>/<h3> (older ones)
  const marks = [...main.matchAll(/<b><u>([\s\S]*?)<\/u><\/b>|<h([23])[^>]*>([\s\S]*?)<\/h\2>|<table class="trainer">|<table width="\d+" align="center">/g)];
  marks.forEach((m, i) => {
    const body = main.slice(m.index, marks[i + 1]?.index ?? main.length);
    if (m[1] !== undefined || m[3] !== undefined) {
      const heading = text(m[1] ?? m[3]);
      const minor = m[2] === "3"; // "Morning", "Surf": a sub-heading, never a part of the place
      const forGames = gamesIn(heading);
      if (SECTION.test(heading)) {
        section = heading.split(/\s*-\s*/)[0].toLowerCase();
        games = forGames.length ? forGames : null;
      } else if (forGames.length) {
        games = forGames;
      } else if (!minor) {
        // A part of the place: "Main Area" is the place itself
        place = /^Main Area$/i.test(heading) || heading === title ? null : heading;
        section = null;
        games = null;
      }
    } else if (m[0].includes("trainer") && section === "trainers") {
      const rows = [...body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]));
      const names = rows[1];
      if (!names?.length) return;
      const name = text(names[0]);
      const levels = [...body.matchAll(/class="level"[^>]*>\s*Level\s*(\d+)/g)].map((l) => Number(l[1]));
      const mons = names.slice(1).map(species).filter(Boolean).map((s, i) => [s, levels[i] ?? 0]);
      if (name && mons.length && mons.every(([, level]) => level > 0)) trainers.push({ place, games, name, mons });
    } else if (!m[0].includes("trainer") && section === "items") {
      for (const row of body.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
        const cells = [...row[1].matchAll(/<td[^>]*class="fooinfo"[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]);
        if (cells.length < 2) continue;
        const note = text(cells[1].match(/<i>([\s\S]*?)<\/i>/)?.[1] ?? "");
        const method = text(cells[1].replace(/<i>[\s\S]*?<\/i>/, ""));
        items.push({ place, games, name: text(cells[0]), method, ...(note ? { note } : {}) });
      }
    }
  });
  // "North Exit: Route 2", "Access To: Ten Carat Hill": the places next to this one
  const intro = main.match(/<td class="foocontent"[^>]*>([\s\S]*?)(?:<p>|<\/td>)/)?.[1] ?? "";
  const neighbors = [...new Set([...intro.matchAll(/<a [^>]*><u>([\s\S]*?)<\/u><\/a>/g)].map((n) => text(n[1])))];
  return { title, trainers, items, neighbors };
}
