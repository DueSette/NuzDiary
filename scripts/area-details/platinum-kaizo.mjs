// Platinum Kaizo's trainers on the roadmap's areas, from the trainer tabs of its community docs
// (see ../platinum-kaizo-docs.mjs). Every trainer you fight, under the place the docs list them
// at, except the roadmap's own battles and the partners who fight beside you. The docs' notes go
// with them: "Optional", "Double battle", the place's weather ("Permanent rain").
// The docs have no items, so there are none.

import { hasKaizoDocs, KAIZO_BATTLES, makeKaizoPlaces, readKaizoTrainers } from "../platinum-kaizo-docs.mjs";

export const games = ["platinum-kaizo"];

// "GalacticfHalimede", "GalacticF Bianca": the docs' class for female grunts runs into the name.
const grunt = (s) => s.replace(/\bGalactic ?[fF] ?(?=[A-Z])/g, "Galactic ");
const titled = (s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
/**
 * The docs' notes in one style: "MULTI BATTLE With Galactic Halimede, Also Appears in Room 5" →
 * "Multi battle with Galactic Halimede, also appears in room 5". Who it's with keeps capitals.
 */
const sentence = (s) => {
  const text = grunt(s.replace(/MUTLI/g, "MULTI"))
    .trim()
    .split(/,\s*/)
    .map((part) => {
      const [, before, partner] = part.match(/^(.*?\bwith\s+)(.+)$/i) ?? [, part, ""];
      return before.toLowerCase().replace(/\bb2b\b/, "back-to-back") + titled(partner);
    })
    .join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};
// Notes in the docs that aren't about the battle
const NOT_NOTES = /^(Creameldudjafar|Zoe wrote this)$/i;

export default function build(areas) {
  if (!hasKaizoDocs()) return null;
  const placeOf = makeKaizoPlaces(areas);
  const nameOf = new Map(areas.map((a) => [a.id, a.name]));
  const battleIds = new Set(KAIZO_BATTLES.flatMap(([, , , refs]) => refs.filter((r) => typeof r === "number")));
  const maps = [];
  const unplaced = new Set();
  for (const t of readKaizoTrainers()) {
    if (battleIds.has(t.id) || !t.id || /PARTNER/i.test(t.title)) continue;
    const [areaId, own] = placeOf(t.place);
    if (!areaId) {
      unplaced.add(t.place);
      continue;
    }
    const area = nameOf.get(areaId);
    const name = grunt(t.title.replace(/\(.*?\)|\*|\?/g, "")).replace(/\s+/g, " ").trim();
    const said = [...t.title.matchAll(/\(([^)]*)\)/g)].map((m) => sentence(m[1])).filter((n) => !NOT_NOTES.test(n));
    // The place's weather ("PERMANENT RAIN"), unless the trainer's own note already says it
    const weather = [...t.place.matchAll(/\(([^)]*)\)/g)]
      .map((m) => sentence(m[1]))
      .filter((n) => !/gauntlet/i.test(n) && !said.some((o) => o.toLowerCase().includes(n.toLowerCase().replace(/^permanent /, ""))));
    const notes = [...said, ...weather];
    maps.push({
      place: own === area ? area : [own, area],
      trainers: [{ name, mons: t.mons.map((m) => [m.species.replace(/-.*$/, ""), m.level]), keep: true, ...(notes.length && { note: notes.join(". ") }) }],
      items: [],
    });
  }
  if (unplaced.size) console.log(`  platinum-kaizo: no area for ${[...unplaced].join(", ")}`);
  return maps;
}
