// A minimal PDF text reader, enough for documents exported from Google Docs (like Emerald
// Seaglass's documentation), so the data build needs no PDF library.
//
// A PDF page is a list of drawing commands, compressed with zlib. Text is drawn by "show text"
// commands (Tj, TJ) whose bytes are glyph numbers in the current font; each font carries a
// ToUnicode table that turns those numbers back into characters. Google Docs places every glyph
// with its own move command, so this joins glyphs that touch into words, using each font's
// glyph widths.
//
// Returns each page's text runs with their position: { page, x, y, text, size }. y grows
// downward (0 is the top of the page), so sorting by y then x gives reading order.

import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

const NUMBER = /^[-+]?\d*\.?\d+$/;

export function readPdfText(path) {
  const data = readFileSync(path).toString("latin1");
  const objects = new Map();
  for (const m of data.matchAll(/(\d+) 0 obj([\s\S]*?)endobj/g)) objects.set(Number(m[1]), m[2]);

  const ref = (body, key) => {
    const m = body.match(new RegExp(`/${key}\\s+(\\d+) 0 R`));
    return m ? Number(m[1]) : null;
  };
  const stream = (num) => {
    const body = objects.get(num) ?? "";
    const start = body.match(/stream\r?\n/);
    if (!start) return "";
    const raw = Buffer.from(body.slice(start.index + start[0].length, body.lastIndexOf("endstream")), "latin1");
    if (!body.slice(0, start.index).includes("/FlateDecode")) return raw.toString("latin1");
    return inflateSync(raw, { finishFlush: 2 /* Z_SYNC_FLUSH: tolerate a trailing newline */ }).toString("latin1");
  };

  // Objects can also live packed inside "object streams"
  for (const [num, body] of [...objects]) {
    if (!body.includes("/ObjStm")) continue;
    const s = stream(num);
    const first = Number(body.match(/\/First (\d+)/)[1]);
    const header = s.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i < header.length; i += 2) {
      const end = i + 3 < header.length ? header[i + 3] : s.length - first;
      if (!objects.has(header[i])) objects.set(header[i], s.slice(first + header[i + 1], first + end));
    }
  }

  const fonts = new Map();
  const font = (num) => {
    if (fonts.has(num)) return fonts.get(num);
    const body = objects.get(num) ?? "";
    const toUnicode = new Map();
    const cmapNum = ref(body, "ToUnicode");
    if (cmapNum) {
      const cmap = stream(cmapNum);
      const utf16 = (hex) => Buffer.from(hex, "hex").swap16().toString("utf16le");
      for (const [, block] of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
        for (const [, code, text] of block.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g))
          toUnicode.set(parseInt(code, 16), utf16(text));
      for (const [, block] of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
        for (const [, lo, hi, dest] of block.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<[0-9A-Fa-f]+>|\[[^\]]*\])/g)) {
          const [a, b] = [parseInt(lo, 16), parseInt(hi, 16)];
          if (dest.startsWith("<")) {
            const base = parseInt(dest.slice(1, -1), 16);
            for (let c = a; c <= b; c++) toUnicode.set(c, String.fromCodePoint(base + c - a));
          } else {
            [...dest.matchAll(/<([0-9A-Fa-f]+)>/g)].forEach(([, hex], i) => toUnicode.set(a + i, utf16(hex)));
          }
        }
    }
    // Glyph widths (in 1/1000 of the font size) from the CID font's /W array:
    // "c [w1 w2 …]" gives widths from c on, "c1 c2 w" gives one width to a range.
    const widths = new Map();
    const descendant = body.match(/\/DescendantFonts\s*\[(\d+) 0 R/);
    const w = descendant && (objects.get(Number(descendant[1])) ?? "").match(/\/W\s*\[([\s\S]*)\]/);
    if (w) {
      const toks = w[1].match(/\[|\]|[-+]?\d*\.?\d+/g);
      for (let i = 0; i < toks.length; ) {
        let code = Number(toks[i]);
        if (toks[i + 1] === "[") {
          let j = i + 2;
          for (; toks[j] !== "]"; j++) widths.set(code++, Number(toks[j]));
          i = j + 1;
        } else {
          for (let c = code; c <= Number(toks[i + 1]); c++) widths.set(c, Number(toks[i + 2]));
          i += 3;
        }
      }
    }
    const entry = { toUnicode, widths, bytes: body.includes("Type0") ? 2 : 1 };
    fonts.set(num, entry);
    return entry;
  };

  const stringBytes = (tok) => {
    if (tok.startsWith("<")) return Buffer.from(tok.slice(1, -1).replace(/\s/g, ""), "hex");
    const escapes = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "(": "(", ")": ")", "\\": "\\" };
    const s = tok.slice(1, -1).replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_, e) => escapes[e] ?? String.fromCharCode(parseInt(e, 8) & 255));
    return Buffer.from(s, "latin1");
  };

  const pageNums = (num) => {
    const body = objects.get(num);
    if (!/\/Type\s*\/Pages/.test(body)) return [num];
    return [...body.match(/\/Kids\s*\[([\s\S]*?)\]/)[1].matchAll(/(\d+) 0 R/g)].flatMap((m) => pageNums(Number(m[1])));
  };
  const catalog = [...objects.values()].find((body) => /\/Type\s*\/Catalog/.test(body));

  const mul = (a, b) => [
    a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
    a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
    a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5],
  ];
  const IDENTITY = [1, 0, 0, 1, 0, 0];
  const TOKEN = /\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]*>|\[|\]|\/[^\s/[\]()<>]+|[-+]?\d*\.?\d+|[A-Za-z'"*]+/g;

  const runs = [];
  pageNums(ref(catalog, "Pages")).forEach((pageNum, index) => {
    const page = objects.get(pageNum);
    const height = Number(page.match(/\/MediaBox\s*\[\s*\S+\s+\S+\s+\S+\s+(\S+)\s*\]/)?.[1] ?? 792);
    const fontDict = (page.match(/\/Font\s*<<([\s\S]*?)>>/) ?? objects.get(ref(page, "Resources"))?.match(/\/Font\s*<<([\s\S]*?)>>/))?.[1] ?? "";
    const pageFonts = new Map([...fontDict.matchAll(/\/([^\s/]+)\s+(\d+) 0 R/g)].map((m) => [m[1], Number(m[2])]));
    const contents = page.match(/\/Contents\s*\[([\s\S]*?)\]/);
    const contentNums = contents ? [...contents[1].matchAll(/(\d+) 0 R/g)].map((m) => Number(m[1])) : [ref(page, "Contents")];
    const content = contentNums.map(stream).join("\n");

    let ctm = IDENTITY, tm = IDENTITY, lm = IDENTITY, leading = 0, size = 10, current = null;
    const saved = [];
    let operands = [];
    let block = []; // glyphs drawn in this BT…ET block
    const flush = () => {
      let run = null;
      for (const g of block) {
        if (run && Math.abs(run.y - g.y) < 1 && g.x - run.end < g.size * 0.12) {
          run.text += g.text;
          run.end = g.x + g.advance;
        } else {
          if (run) runs.push(run);
          run = { page: index + 1, x: g.x, y: g.y, text: g.text, size: g.size, end: g.x + g.advance };
        }
      }
      if (run) runs.push(run);
      block = [];
    };
    const show = (bytes) => {
      if (!current) return;
      const f = font(current);
      let text = "", advance = 0;
      for (let i = 0; i + f.bytes <= bytes.length; i += f.bytes) {
        const code = f.bytes === 2 ? bytes.readUInt16BE(i) : bytes[i];
        text += f.toUnicode.get(code) ?? (f.bytes === 1 ? String.fromCharCode(code) : "");
        advance += f.widths.get(code) ?? 500;
      }
      const m = mul(tm, ctm);
      const scaled = size * Math.abs(ctm[0] || 1);
      // PDF y grows upward from the bottom of the page; flip it so it reads top to bottom
      block.push({ x: m[4], y: height - m[5], text, size: scaled, advance: (advance / 1000) * scaled });
    };
    const nums = () => operands.filter((o) => NUMBER.test(o)).map(Number);

    for (const tok of content.match(TOKEN) ?? []) {
      if ("(<[]/".includes(tok[0]) || NUMBER.test(tok)) {
        operands.push(tok);
        continue;
      }
      switch (tok) {
        case "q": saved.push(ctm); break;
        case "Q": ctm = saved.pop() ?? IDENTITY; break;
        case "cm": ctm = mul(nums().slice(-6), ctm); break;
        case "BT": tm = lm = IDENTITY; break;
        case "ET": flush(); break;
        case "Tf": current = pageFonts.get(operands[0].slice(1)) ?? null; size = Number(operands.at(-1)); break;
        case "TL": leading = nums().at(-1); break;
        case "Td":
        case "TD": {
          const [x, y] = nums().slice(-2);
          if (tok === "TD") leading = -y;
          tm = lm = mul([1, 0, 0, 1, x, y], lm);
          break;
        }
        case "Tm": tm = lm = nums().slice(-6); break;
        case "T*": tm = lm = mul([1, 0, 0, 1, 0, -leading], lm); break;
        case "Tj": case "'": case '"': show(stringBytes(operands.at(-1))); break;
        case "TJ": for (const o of operands) if (o[0] === "(" || o[0] === "<") show(stringBytes(o)); break;
      }
      operands = [];
    }
    flush();
  });
  return runs.map(({ end, ...run }) => run);
}

/** The runs grouped into lines (runs within `tolerance` of the same y), each sorted left to right. */
export function toLines(runs, tolerance = 3) {
  const lines = [];
  for (const run of [...runs].sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x)) {
    const line = lines.at(-1);
    if (line && line.page === run.page && Math.abs(line.y - run.y) <= tolerance) line.runs.push(run);
    else lines.push({ page: run.page, y: run.y, runs: [run] });
  }
  for (const line of lines) line.runs.sort((a, b) => a.x - b.x);
  return lines;
}
