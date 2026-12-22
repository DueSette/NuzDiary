// How each encounter method looks: a colour and a small icon, so an area's table reads at a
// glance (green grass, blue water, light-blue rods...). The icons are simple SVGs drawn here.

import { methodLabel } from "../data/encounterData";

type IconName = "grass" | "cave" | "building" | "water" | "rod" | "dive" | "rock" | "tree" | "gift" | "egg" | "star" | "sparkle";

interface MethodLook {
  label: string;
  color: string;
  icon: IconName;
}

const GRASS = "#43a047";
const CAVE = "#8d6e63";
const WATER = "#1e88e5";
const ROD = "#4fb8e8";
const DIVE = "#283593";
const TREE = "#6d8b2f";
const GIFT = "#e0457b";
const SPECIAL = "#8e44ad";

const LOOKS: Record<string, Omit<MethodLook, "label">> = {
  "dark-grass": { color: "#2e6b30", icon: "grass" },
  "grass-spots": { color: "#7cb342", icon: "sparkle" },
  "cave-spots": { color: CAVE, icon: "sparkle" },
  "bridge-spots": { color: "#78909c", icon: "sparkle" },
  surf: { color: WATER, icon: "water" },
  "surf-spots": { color: WATER, icon: "sparkle" },
  "old-rod": { color: ROD, icon: "rod" },
  "good-rod": { color: ROD, icon: "rod" },
  "super-rod": { color: ROD, icon: "rod" },
  "super-rod-spots": { color: ROD, icon: "rod" },
  fishing: { color: ROD, icon: "rod" },
  "feebas-tile-fishing": { color: ROD, icon: "rod" },
  seaweed: { color: DIVE, icon: "dive" },
  "rock-smash": { color: CAVE, icon: "rock" },
  headbutt: { color: TREE, icon: "tree" },
  "headbutt-low": { color: TREE, icon: "tree" },
  "headbutt-normal": { color: TREE, icon: "tree" },
  "headbutt-high": { color: TREE, icon: "tree" },
  "honey-tree": { color: "#e0a526", icon: "tree" },
  "hidden-grotto": { color: "#26a69a", icon: "sparkle" },
  gift: { color: GIFT, icon: "gift" },
  "gift-egg": { color: GIFT, icon: "egg" },
  static: { color: "#e53935", icon: "star" },
  // Gen 6–7
  horde: { color: "#558b2f", icon: "grass" },
  "yellow-flowers": { color: "#e0b020", icon: "grass" },
  "red-flowers": { color: "#d8434b", icon: "grass" },
  "purple-flowers": { color: "#8e5cc2", icon: "grass" },
  "rough-terrain": { color: CAVE, icon: "rock" },
  "berry-trees": { color: TREE, icon: "tree" },
  "trash-can-ambush": { color: "#78909c", icon: "sparkle" },
  "rustling-bush-ambush": { color: "#7cb342", icon: "sparkle" },
  "ceiling-ambush": { color: CAVE, icon: "sparkle" },
  "ground-ambush": { color: CAVE, icon: "sparkle" },
  "sky-ambush": { color: "#64b5f6", icon: "sparkle" },
  sos: { color: "#f57c00", icon: "sparkle" },
  "bubbling-spots": { color: ROD, icon: "rod" },
  "sos-from-bubbling-spot": { color: "#f57c00", icon: "rod" },
  "island-scan": { color: SPECIAL, icon: "star" },
  overworld: { color: "#2e7d32", icon: "grass" },
  "overworld-flying": { color: "#64b5f6", icon: "sparkle" },
  "overworld-dirt": { color: CAVE, icon: "rock" },
  "overworld-water": { color: WATER, icon: "water" },
  wanderer: { color: "#c62828", icon: "star" },
  "wanderer-water": { color: "#c62828", icon: "water" },
};

// "walk" covers tall grass, caves and buildings alike, so the area's name decides which.
// Only a guide: a wrong guess just shows the grass look for a cave.
const CAVE_NAMES = /cave|cavern|tunnel|mt\.|mount |mountain|mine|grotto|chamber|ruins|victory road|seafloor|seafoam|iron island|underground|chasm|abyss|lair|depths|maze|dragonspiral|gate|well\b|whirl|ice path|dragon's den|falls|fiery path|ravaged path|pillar|temple|passage|slab/i;
const BUILDING_NAMES = /tower|mansion|ship|s\.s\.|building|house|lab\b|power plant|gym|hideout|castle|factory|lighthouse|warehouse|museum|sewer|hotel|palace|department|chateau|mauville|frigate|silph|ironworks/i;

/** The label, colour and icon for a method, e.g. Surfing in blue with waves. */
export function methodLook(method: string, areaName = ""): MethodLook {
  if (method === "walk") {
    if (BUILDING_NAMES.test(areaName)) return { label: "Walking", color: "#78909c", icon: "building" };
    if (CAVE_NAMES.test(areaName)) return { label: "Cave", color: CAVE, icon: "cave" };
    return { label: "Tall grass", color: GRASS, icon: "grass" };
  }
  // The source doesn't say how (see "wild" in encounterData.ts): the area's look, labelled as unknown.
  if (method === "wild") return { ...methodLook("walk", areaName), label: "Found here (method not listed)" };
  const look = LOOKS[method] ?? { color: SPECIAL, icon: "star" as const };
  return { ...look, label: methodLabel(method) };
}

/**
 * An area's methods with one entry per distinct icon: Old, Good and Super Rod look the same, so
 * they share one, labelled with all three. Each entry is [the first method, the joined label].
 */
export function distinctLooks(methods: string[], areaName = ""): [string, string][] {
  const groups = new Map<string, { method: string; labels: string[] }>();
  for (const method of methods) {
    const look = methodLook(method, areaName);
    const key = `${look.icon} ${look.color}`;
    const group = groups.get(key);
    if (group) group.labels.push(look.label);
    else groups.set(key, { method, labels: [look.label] });
  }
  return [...groups.values()].map(({ method, labels }) => [method, labels.join(", ")]);
}

/** 16×16 line icons, drawn in the current text colour. */
const PATHS: Record<IconName, string> = {
  grass: "M3 14c0-4 1-7 2-9M8 14c0-5 0-8 0-11M13 14c0-4-1-7-2-9M5.5 14c0-3 .5-5 1.5-6.5M10.5 14c0-3-.5-5-1.5-6.5",
  cave: "M1.5 14.5h13M2.5 14.5C2.5 8 5 3.5 8 3.5s5.5 4.5 5.5 11M6 14.5c0-3 .8-5 2-5s2 2 2 5",
  building: "M3 14.5V4l5-2.5L13 4v10.5M1.5 14.5h13M6.5 14.5v-4h3v4M5.5 6.5h1M9.5 6.5h1",
  water: "M1 6c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4.5 0M1 10.5c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4.5 0",
  rod: "M2 14L12 2M12 2v8.5M12 10.5a1.5 1.5 0 1 1-2 1.4",
  dive: "M8 2v8M5 7l3 3 3-3M2.5 13.5c1.2-1 2.3-1 3.5 0s2.3 1 3.5 0 2.3-1 3.5 0",
  rock: "M2 13.5l1.5-6 4-4 5 2 1.5 8zM7.5 3.5l1 4-3 2M8.5 7.5l3.5 1",
  tree: "M8 14.5v-4M4 10.5h8L8 1.5zM5 7h6",
  gift: "M2.5 7h11v7.5h-11zM1.5 4.5h13V7h-13zM8 4.5v10M8 4.5C6 1 3.5 2.5 5 4.5M8 4.5c2-3.5 4.5-2 3 0",
  egg: "M8 1.5c3 0 5 5 5 8a5 5 0 0 1-10 0c0-3 2-8 5-8z",
  star: "M8 1.5l1.9 4.2 4.6.5-3.4 3.1 1 4.5L8 11.5l-4.1 2.3 1-4.5L1.5 6.2l4.6-.5z",
  sparkle: "M8 1.5v4M8 10.5v4M1.5 8h4M10.5 8h4M3.5 3.5l2 2M10.5 10.5l2 2M12.5 3.5l-2 2M5.5 10.5l-2 2",
};

/** A method's icon in a coloured circle. */
/** `label` replaces the method's own, e.g. one icon standing for Old, Good and Super Rod */
export function MethodIcon({ method, areaName, label }: { method: string; areaName?: string; label?: string }) {
  const look = methodLook(method, areaName);
  return (
    <span className="method-icon" style={{ background: look.color }} title={label ?? look.label} aria-hidden>
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d={PATHS[look.icon]} />
      </svg>
    </span>
  );
}
