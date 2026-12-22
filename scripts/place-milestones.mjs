// Works out where each milestone battle falls among a game's encounter areas, so the app can
// show one roadmap: areas and battles in story order.
//
// Our areas are in our own story order (scripts/roadmaps/), and nuzlocke.app lists places and
// battles in its own. The two mostly agree but not always (optional caves, side routes), so each
// battle goes at the point in our order that best agrees with everything nuzlocke.app lists
// before and after it, and battles never move backwards.

const key = (name) => name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");

/**
 * @param areas our encounter areas, in order ({ id, name, postGame? })
 * @param entries nuzlocke.app's list for the game: routes and battles in its story order
 * @returns battle id (`value`) → the id of the area it comes after, or null for "before any area"
 */
export function placeMilestones(areas, entries) {
  const index = new Map(areas.map((area, i) => [key(area.name), i]));
  // A battle's own place: the area itself, or the town for a building in it ("Lavaridge Gym"
  // → "Lavaridge Town", "Mossdeep Space Center" → "Mossdeep City").
  const ownPlace = (name) => {
    if (index.has(key(name))) return index.get(key(name));
    const town = key(name.split(/\s+/)[0]);
    if (town.length < 4) return undefined;
    // The town or city itself before another place named after it ("Driftveil Drawbridge")
    const named = areas.filter((area) => key(area.name).startsWith(town));
    const match = areas.indexOf(named.find((area) => /^(city|town|village|island)?$/.test(key(area.name).slice(town.length))) ?? named[0]);
    return match >= 0 ? match : undefined;
  };
  // Our position of every place nuzlocke.app lists, in its order (-1 when we don't have it).
  const positions = entries.map((entry) => index.get(key(entry.name)) ?? -1);
  const placement = {};
  let previous = -1;
  const storyEnd = areas.findIndex((area) => area.postGame);
  const ownPlaces = entries.map((entry) => (entry.type === "route" ? undefined : ownPlace(entry.name)));
  // Battles listed before the Elite Four and Champion (values e1–e4, c) are part of the story,
  // even when their own place is a post-game area (Sun and Moon's Aether Paradise, whose only
  // Pokémon is a post-game gift).
  const lastLeague = entries.findLastIndex((entry) => entry.type !== "route" && /^(e[1-4]|c\d?)$/.test(entry.value));
  const storyLater = entries.map((_, i) => i < lastLeague);
  entries.forEach((entry, i) => {
    if (entry.type === "route") return;
    const before = positions.slice(0, i + 1).filter((p) => p >= 0); // includes the battle's own place
    const after = positions.slice(i + 1).filter((p, j) => p >= 0 && entries[i + 1 + j].type === "route");
    const own = ownPlaces[i];
    // After area `at` (−1 = before all): count the places that would end up on the wrong side.
    // The battle's own place counts most: it must come before, and the battle shouldn't drift
    // far past it.
    // Story battles stay before the post-game areas, unless that's where they happen.
    const last = storyEnd < 0 || (own !== undefined && own >= storyEnd && !storyLater[i]) ? areas.length - 1 : storyEnd - 1;
    let best = -1, bestCost = Infinity;
    for (let at = -1; at <= last; at++) {
      let cost = before.filter((p) => p > at).length + after.filter((p) => p <= at).length;
      if (own !== undefined) cost += own > at ? 5 : own < at ? 3 : 0;
      // On a tie, the earliest spot.
      if (cost < bestCost) [best, bestCost] = [at, cost];
    }
    previous = Math.max(previous, best);
    placement[entry.value] = previous >= 0 ? areas[previous].id : null;
  });
  return placement;
}
