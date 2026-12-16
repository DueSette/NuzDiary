// Corrects nuzlocke.app's boss teams against a better source: the pret decompilations for the
// official games, the hack's own trainer docs for ROM hacks. nuzlocke.app still says which
// battles there are and in what order; this fixes the Pokémon and levels in them.
//
// Only changes that one party in the source clearly explains are made, safest first:
// 1. The same Pokémon at other levels: take the source's levels.
// 2. One Pokémon different (same level): take the source's.
// 3. One Pokémon too many: drop it, when the rest is exactly a party.
// Of the parties that fit, the one needing the fewest changes is used, if it's the only one.
// 4. A double battle listed as one team: one party matches exactly, and the rest is fixed
//    against another party by the rules above.
// Anything else is left alone and reported, to be checked by hand.

/** "Geodude:12,Onix:14" in any order */
const key = (mons) => mons.map((m) => `${m.species}:${m.level}`).sort().join(",");
const speciesKey = (mons) => mons.map((m) => m.species).sort().join(",");

/** Exact species-and-level matches between two teams */
function overlap(a, b) {
  const rest = b.map((m) => `${m.species}:${m.level}`);
  let count = 0;
  for (const m of a) {
    const i = rest.indexOf(`${m.species}:${m.level}`);
    if (i >= 0) rest.splice(i, 1), count++;
  }
  return count;
}

/** Parties not counting copies (the same party often belongs to several trainers) */
const distinct = (parties) => [...new Map(parties.map((p) => [key(p.mons), p])).values()];

/** `members` with `source`'s levels, matched by species (equal levels first) */
function withLevels(members, source) {
  const rest = [...source];
  const take = (m, sameLevel) => {
    const i = rest.findIndex((s) => s.species === m.species && (!sameLevel || s.level === m.level));
    return i < 0 ? null : rest.splice(i, 1)[0];
  };
  const exact = members.map((m) => take(m, true));
  return members.map((m, i) => ({ ...m, level: (exact[i] ?? take(m, false)).level }));
}

/**
 * The corrected members, or null when no single fix explains the difference. Every party that
 * one of the rules fits is a candidate; the one needing the fewest changes wins, if it's alone.
 */
function fix(members, parties) {
  const candidates = [];
  for (const party of distinct(parties)) {
    const source = party.mons;
    const exact = overlap(members, source);
    // 1. Same Pokémon, other levels: a change per level
    if (speciesKey(source) === speciesKey(members)) {
      candidates.push({ cost: members.length - exact, fixed: withLevels(members, source) });
      continue;
    }
    // 2. One Pokémon different, same level
    if (source.length === members.length && exact === members.length - 1) {
      const rest = [...source];
      const unmatched = members.filter((m) => {
        const i = rest.findIndex((s) => s.species === m.species && s.level === m.level);
        return i < 0 || !rest.splice(i, 1);
      });
      const [from, to] = [unmatched[0], rest[0]];
      if (from.level === to.level) {
        // Its moves, item and ability were the other Pokémon's; the source's build replaces them
        const swapped = { species: to.species, level: to.level, ...(from.ifStarter && { ifStarter: from.ifStarter }) };
        candidates.push({ cost: 1.5, fixed: members.map((m) => (m === from ? swapped : m)) });
      }
      continue;
    }
    // 3. One Pokémon too many
    if (source.length >= 2 && source.length === members.length - 1 && overlap(source, members) === source.length) {
      const rest = [...source];
      candidates.push({ cost: 1.5, fixed: members.filter((m) => {
        const i = rest.findIndex((s) => s.species === m.species && s.level === m.level);
        return i >= 0 && rest.splice(i, 1);
      }) });
    }
  }
  if (!candidates.length) return null;
  const best = Math.min(...candidates.map((c) => c.cost));
  const top = candidates.filter((c) => c.cost === best);
  return top.length === 1 ? top[0].fixed : null;
}

/** Whether `members` is one party, or two together (a double battle) */
function matches(members, parties) {
  const k = key(members);
  if (parties.some((p) => key(p.mons) === k)) return true;
  const inside = parties.filter((p) => p.mons.length && overlap(p.mons, members) === p.mons.length);
  return inside.some((a) => inside.some((b) => a !== b && key([...a.mons, ...b.mons]) === k));
}

/** `fix`, or for a double battle: one party exact, the other half fixed */
function fixWithDoubles(members, parties) {
  const single = fix(members, parties);
  if (single) return single;
  const halves = distinct(parties.filter((p) => p.mons.length >= 2 && p.mons.length <= members.length - 2 && overlap(p.mons, members) === p.mons.length));
  const fixes = halves
    .map((half) => {
      const rest = [...half.mons];
      const others = members.filter((m) => {
        const i = rest.findIndex((s) => s.species === m.species && s.level === m.level);
        return i < 0 || !rest.splice(i, 1);
      });
      const fixed = !matches(others, parties) && fix(others, parties);
      // (Not one that drops a Pokémon: the halves would no longer line up)
      return fixed && fixed.length === others.length ? members.map((m) => (others.includes(m) ? fixed[others.indexOf(m)] : m)) : null;
    })
    .filter(Boolean);
  return fixes.length === 1 ? fixes[0] : null;
}

const STARTERS = ["grass", "fire", "water"];
const SHARED = Symbol("shared");

/**
 * Corrects a boss's team in place against `parties` ([{ name, mons: [{ species, level }] }]).
 * Rival teams are checked once per starter. Pokémon every variant shares are split into a copy
 * per variant first (the source can have them at different levels), and joined back afterwards
 * where the copies still agree. Returns what changed and what couldn't be fixed.
 */
export function correctTeam(team, parties) {
  const changes = [];
  const unfixed = [];
  const hasVariants = team.some((m) => m.ifStarter);
  if (hasVariants) {
    const expanded = team.flatMap((m, index) => (m.ifStarter ? [m] : STARTERS.map((ifStarter) => ({ ...m, ifStarter, [SHARED]: index }))));
    team.splice(0, team.length, ...expanded);
  }
  for (const variant of hasVariants ? STARTERS : [null]) {
    const members = team.filter((m) => !m.ifStarter || m.ifStarter === variant);
    if (!members.length || matches(members, parties)) continue;
    const fixed = fixWithDoubles(members, parties);
    if (!fixed) {
      unfixed.push({ variant, team: members });
      continue;
    }
    changes.push({
      variant,
      before: members.map((m) => `${m.species} ${m.level}`).join(", "),
      after: fixed.map((m) => `${m.species} ${m.level}`).join(", "),
    });
    // Replace this variant's members with the fixed ones, keeping the team's order
    const at = team.indexOf(members[0]);
    for (const m of members) team.splice(team.indexOf(m), 1);
    team.splice(at, 0, ...fixed.map((m, i) => (members[i]?.[SHARED] !== undefined ? { ...m, [SHARED]: members[i][SHARED] } : m)));
  }
  if (hasVariants) {
    // Join a shared Pokémon's copies back into one where all three are still the same
    const strip = ({ ifStarter, ...rest }) => JSON.stringify(rest);
    const joined = [];
    const done = new Set();
    for (const m of team) {
      const index = m[SHARED];
      if (index === undefined) { joined.push(m); continue; }
      if (done.has(index)) continue;
      const copies = team.filter((c) => c[SHARED] === index);
      const same = copies.length === 3 && copies.every((c) => strip(c) === strip(copies[0]));
      if (same) {
        const { ifStarter, ...one } = copies[0];
        joined.push(one);
        done.add(index);
      } else joined.push(m);
    }
    for (const m of joined) delete m[SHARED];
    team.splice(0, team.length, ...joined);
  }
  return { changes, unfixed };
}
