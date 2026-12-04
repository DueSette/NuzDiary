// The Nuzlocke rules NuzDiary knows about: two presets, and optional rules players can add.

export interface Rule {
  id: string;
  name: string;
  description: string;
}

export type RulePreset = "regular" | "hardcore";

/** The rules every Nuzlocke has. */
const CORE_RULES: Rule[] = [
  { id: "faint-dead", name: "Faint = dead", description: "A Pokémon that faints is dead: box it for good or release it." },
  { id: "first-encounter", name: "First encounter only", description: "You may only catch the first Pokémon you meet in each area." },
];

const HARDCORE_RULES: Rule[] = [
  { id: "level-caps", name: "Level caps", description: "Your Pokémon can't go above the level of the next Gym Leader's or boss's ace." },
  { id: "no-battle-items", name: "No items in battle", description: "No Potions, revives or X items during battles. Held items are still fine." },
  { id: "set-mode", name: "Set battle style", description: "No free switch when the opponent's Pokémon faints." },
];

export const PRESETS: Record<RulePreset, { name: string; description: string; rules: Rule[] }> = {
  regular: { name: "Regular", description: "The classic Nuzlocke.", rules: CORE_RULES },
  hardcore: {
    name: "Hardcore",
    description: "Classic rules, plus level caps, no items in battle and set battle style.",
    rules: [...CORE_RULES, ...HARDCORE_RULES],
  },
};

export const OPTIONAL_RULES: Rule[] = [
  { id: "dupes", name: "Dupes clause", description: "If the first encounter is a species (or evolution line) you already caught, keep looking." },
  { id: "shiny", name: "Shiny clause", description: "Shiny Pokémon can always be caught, even outside the first encounter." },
  {
    id: "roar-selfdestruct",
    name: "Roar / Self-Destruct clause",
    description: "If the encounter flees, or knocks itself out, before you can catch it, you can re-roll it.",
  },
  { id: "no-held-items", name: "No held items", description: "Your Pokémon can't hold items in battle." },
  { id: "nickname", name: "Nickname everything", description: "Every Pokémon you catch gets a nickname." },
  { id: "gift-clause", name: "Gift clause", description: "Gift Pokémon don't use up the area's encounter." },
  { id: "no-legendaries", name: "No legendaries", description: "Legendary Pokémon can't be used, even if caught." },
];

export const findOptionalRule = (id: string) => OPTIONAL_RULES.find((rule) => rule.id === id);
