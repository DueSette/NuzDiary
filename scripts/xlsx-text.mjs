// A minimal .xlsx reader for the data build (like pdf-text.mjs, so it needs no library): an
// .xlsx file is a zip of XML files; each sheet lists its cells, and text cells point into one
// shared table of strings. Only what the hack docs need: cell text by row and column.

import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";

/** The zip's files by name, from its central directory. */
function unzip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The end-of-central-directory record is in the last 64 kB (after an optional comment)
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip file");
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const files = new Map();
  for (let i = 0; i < count; i++) {
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extra = view.getUint16(at + 30, true);
    const comment = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    const dataAt = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(dataAt, dataAt + size);
    files.set(name, () => new TextDecoder().decode(method === 8 ? inflateRawSync(data) : data));
    at += 46 + nameLength + extra + comment;
  }
  return files;
}

const unescape = (text) =>
  text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&");
/** The text of every <t> in a piece of XML, joined (rich text splits a string into runs) */
const textOf = (xml) => unescape([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));
/** "AB12" → 27 (0-based column) */
const columnOf = (ref) => [...ref.match(/^[A-Z]+/)[0]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/**
 * Every sheet of an .xlsx file: Map of sheet name → rows, each row a sparse array of cell texts
 * by column (0-based), with the sheet's row numbers kept as indexes.
 */
export function readXlsx(path) {
  const files = unzip(readFileSync(path));
  const read = (name) => files.get(name)?.() ?? "";
  const strings = [...read("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));
  const targets = Object.fromEntries([...read("xl/_rels/workbook.xml.rels").matchAll(/<Relationship [^>]*?Id="([^"]+)"[^>]*?Target="([^"]+)"/g)].map((m) => [m[1], m[2]]));
  const sheets = new Map();
  for (const m of read("xl/workbook.xml").matchAll(/<sheet [^>]*?name="([^"]+)"[^>]*?r:id="([^"]+)"/g)) {
    const target = targets[m[2]].replace(/^\/?xl\//, "");
    const rows = [];
    for (const row of read(`xl/${target}`).matchAll(/<row [^>]*?r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [];
      for (const c of row[2].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = c[1].match(/r="([A-Z]+\d+)"/)?.[1];
        const type = c[1].match(/t="(\w+)"/)?.[1];
        const value = c[2]?.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        const text = type === "s" ? strings[Number(value)] : type === "inlineStr" ? textOf(c[2] ?? "") : value !== undefined ? unescape(value) : "";
        if (ref && text?.trim()) cells[columnOf(ref)] = text.trim();
      }
      rows[Number(row[1])] = cells;
    }
    sheets.set(unescape(m[1]), rows);
  }
  return sheets;
}
