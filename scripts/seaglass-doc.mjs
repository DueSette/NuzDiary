// Reads Pokémon Emerald Seaglass's documentation (a PDF exported from Google Docs, by Nemo622)
// for its Pokémon table: each species' types and where it's found. Shared by
// build-seaglass.mjs (encounters) and build-dex.mjs (types).
//
// The PDF isn't downloaded by download-data.mjs (it's shared by hand, not hosted anywhere
// stable): put the documentation at SEAGLASS_DOC. Without it, the Seaglass steps are skipped.

import { existsSync } from "node:fs";
import { readPdfText, toLines } from "./pdf-text.mjs";

export const SEAGLASS_DOC = "data-source/hacks/emerald-seaglass.pdf";

// The table's columns, by where they start on the page (in points from the left edge)
const NAME_COLUMN = [50, 200];
const TYPES_COLUMN = [200, 350];
const LOCATION_FROM = 350;

/** Lines of a wrapped cell sit this close together; separate rows are further apart. */
const WRAPPED_LINE_GAP = 16;

/**
 * The Pokémon table's rows, in order: { name, types, location }, with `location` as written
 * (e.g. "Wild: 104, 106. Fish: 109 (GR). Pacifidlog Scuba Safari"). Null without the PDF.
 */
export function readSeaglassTable() {
  if (!existsSync(SEAGLASS_DOC)) return null;
  const lines = toLines(readPdfText(SEAGLASS_DOC));
  const textOf = (line) => line.runs.map((r) => r.text).join(" ");
  const start = lines.findIndex((line) => line.runs.some((r) => r.text === "Location"));
  const end = lines.findIndex((line) => textOf(line).startsWith("Extra, Easter Egg"));
  if (start < 0 || end < 0) throw new Error(`${SEAGLASS_DOC}: couldn't find the Pokémon table`);

  const inColumn = ([from, to]) => (r) => r.x >= from && r.x < to;
  const isRow = (line) => line.runs.some(inColumn(NAME_COLUMN));

  // A cell that wraps puts some of its lines above the row's own line and some below, so group
  // tightly spaced lines together first, then give each group's lines to its row.
  const groups = [];
  for (const line of lines.slice(start + 1, end)) {
    const last = groups.at(-1)?.at(-1);
    if (last && last.page === line.page && line.y - last.y <= WRAPPED_LINE_GAP) groups.at(-1).push(line);
    else groups.push([line]);
  }

  const rows = [];
  for (const group of groups) {
    const rowLines = group.filter(isRow);
    if (rowLines.length === 0) throw new Error(`${SEAGLASS_DOC}: table text with no row: ${group.map(textOf).join(" / ")}`);
    const nearestRow = (line) => rowLines.reduce((a, b) => (Math.abs(b.y - line.y) < Math.abs(a.y - line.y) ? b : a));
    for (const rowLine of rowLines) {
      const own = group.filter((line) => (isRow(line) ? line === rowLine : nearestRow(line) === rowLine));
      rows.push({
        name: rowLine.runs.filter(inColumn(NAME_COLUMN)).map((r) => r.text).join(" "),
        types: rowLine.runs.filter(inColumn(TYPES_COLUMN)).map((r) => r.text.toLowerCase()),
        location: own.flatMap((line) => line.runs.filter((r) => r.x >= LOCATION_FROM).map((r) => r.text)).join(" "),
      });
    }
  }
  return rows;
}

// The doc's spellings that aren't our species names (src/data/species.json)
const NAME_FIXES = { nidoranf: "Nidoran♀", nidoranm: "Nidoran♂", dundunsparce: "Dudunsparce" };

/** Turns the doc's names ("Mime_Jr", "Farfetch'd") into our species names; throws on unknown ones. */
export function makeSpeciesResolver(speciesList) {
  const key = (name) => name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
  const byKey = new Map(speciesList.map((name) => [key(name), name]));
  return (raw) => {
    const name = NAME_FIXES[key(raw)] ?? byKey.get(key(raw));
    if (!name) throw new Error(`${SEAGLASS_DOC}: unknown Pokémon "${raw}"`);
    return name;
  };
}
