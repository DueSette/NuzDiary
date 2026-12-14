// Species numbers in Inclement Emerald (v1.13, BuffelSaft/pokeemerald), built on the pokeemerald
// expansion. Unlike the original games, whose internal order puts Hoenn's Pokémon after 25 unused
// slots, it numbers species 1–898 in National Pokédex order (Bulbasaur to Calyrex), then alternate
// forms from 899 on, in the order of its include/constants/species.h (FORMS_START + 1, + 2, ...).
// Other expansion versions number their forms differently, so this table is Inclement's only.

/** ROM hacks (ids in src/data/hacks.ts) whose saves use this numbering */
export const EXPANSION_HACKS = new Set(["inclement-emerald"]);

/** The last species numbered in National Pokédex order (Calyrex) */
export const EXPANSION_LAST_NATIONAL = 898;

/** Species 899, 900, ...: [National Pokédex number, form name] */
const FORMS: [number, string][] = [
  [3, "Mega"], [6, "Mega X"], [6, "Mega Y"], [9, "Mega"], [15, "Mega"], [18, "Mega"], [65, "Mega"], [80, "Mega"],
  [94, "Mega"], [115, "Mega"], [127, "Mega"], [130, "Mega"], [142, "Mega"], [150, "Mega X"], [150, "Mega Y"],
  [181, "Mega"], [208, "Mega"], [212, "Mega"], [214, "Mega"], [229, "Mega"], [248, "Mega"], [254, "Mega"],
  [257, "Mega"], [260, "Mega"], [282, "Mega"], [302, "Mega"], [303, "Mega"], [306, "Mega"], [308, "Mega"],
  [310, "Mega"], [319, "Mega"], [323, "Mega"], [334, "Mega"], [354, "Mega"], [359, "Mega"], [362, "Mega"],
  [373, "Mega"], [376, "Mega"], [380, "Mega"], [381, "Mega"], [428, "Mega"], [445, "Mega"], [448, "Mega"],
  [460, "Mega"], [475, "Mega"], [531, "Mega"], [719, "Mega"], [384, "Mega"], [382, "Primal"], [383, "Primal"],
  [19, "Alolan"], [20, "Alolan"], [26, "Alolan"], [27, "Alolan"], [28, "Alolan"], [37, "Alolan"], [38, "Alolan"],
  [50, "Alolan"], [51, "Alolan"], [52, "Alolan"], [53, "Alolan"], [74, "Alolan"], [75, "Alolan"], [76, "Alolan"],
  [88, "Alolan"], [89, "Alolan"], [103, "Alolan"], [105, "Alolan"], [52, "Galarian"], [77, "Galarian"],
  [78, "Galarian"], [79, "Galarian"], [80, "Galarian"], [83, "Galarian"], [110, "Galarian"], [122, "Galarian"],
  [144, "Galarian"], [145, "Galarian"], [146, "Galarian"], [199, "Galarian"], [222, "Galarian"], [263, "Galarian"],
  [264, "Galarian"], [554, "Galarian"], [555, "Galarian"], [562, "Galarian"], [618, "Galarian"], [25, "Cosplay"],
  [25, "Rock Star"], [25, "Belle"], [25, "Pop Star"], [25, "Ph D"], [25, "Libre"], [25, "Original Cap"],
  [25, "Hoenn Cap"], [25, "Sinnoh Cap"], [25, "Unova Cap"], [25, "Kalos Cap"], [25, "Alola Cap"],
  [25, "Partner Cap"], [25, "World Cap"], [172, "Spiky Eared"], [201, "B"], [201, "C"], [201, "D"], [201, "E"],
  [201, "F"], [201, "G"], [201, "H"], [201, "I"], [201, "J"], [201, "K"], [201, "L"], [201, "M"], [201, "N"],
  [201, "O"], [201, "P"], [201, "Q"], [201, "R"], [201, "S"], [201, "T"], [201, "U"], [201, "V"], [201, "W"],
  [201, "X"], [201, "Y"], [201, "Z"], [201, "Emark"], [201, "Qmark"], [351, "Sunny"], [351, "Rainy"], [351, "Snowy"],
  [386, "Attack"], [386, "Defense"], [386, "Speed"], [412, "Sandy Cloak"], [412, "Trash Cloak"],
  [413, "Sandy Cloak"], [413, "Trash Cloak"], [421, "Sunshine"], [422, "East Sea"], [423, "East Sea"], [479, "Heat"],
  [479, "Wash"], [479, "Frost"], [479, "Fan"], [479, "Mow"], [487, "Origin"], [492, "Sky"], [493, "Fighting"],
  [493, "Flying"], [493, "Poison"], [493, "Ground"], [493, "Rock"], [493, "Bug"], [493, "Ghost"], [493, "Steel"],
  [493, "Fire"], [493, "Water"], [493, "Grass"], [493, "Electric"], [493, "Psychic"], [493, "Ice"], [493, "Dragon"],
  [493, "Dark"], [493, "Fairy"], [550, "Blue Striped"], [555, "Zen Mode"], [555, "Zen Mode Galarian"],
  [585, "Summer"], [585, "Autumn"], [585, "Winter"], [586, "Summer"], [586, "Autumn"], [586, "Winter"],
  [641, "Therian"], [642, "Therian"], [645, "Therian"], [646, "White"], [646, "Black"], [647, "Resolute"],
  [648, "Pirouette"], [649, "Douse Drive"], [649, "Shock Drive"], [649, "Burn Drive"], [649, "Chill Drive"],
  [658, "Battle Bond"], [658, "Ash"], [666, "Polar"], [666, "Tundra"], [666, "Continental"], [666, "Garden"],
  [666, "Elegant"], [666, "Meadow"], [666, "Modern"], [666, "Marine"], [666, "Archipelago"], [666, "High Plains"],
  [666, "Sandstorm"], [666, "River"], [666, "Monsoon"], [666, "Savanna"], [666, "Sun"], [666, "Ocean"],
  [666, "Jungle"], [666, "Fancy"], [666, "Poke Ball"], [669, "Yellow Flower"], [669, "Orange Flower"],
  [669, "Blue Flower"], [669, "White Flower"], [670, "Yellow Flower"], [670, "Orange Flower"], [670, "Blue Flower"],
  [670, "White Flower"], [670, "Eternal Flower"], [671, "Yellow Flower"], [671, "Orange Flower"],
  [671, "Blue Flower"], [671, "White Flower"], [676, "Heart Trim"], [676, "Star Trim"], [676, "Diamond Trim"],
  [676, "Debutante Trim"], [676, "Matron Trim"], [676, "Dandy Trim"], [676, "La Reine Trim"], [676, "Kabuki Trim"],
  [676, "Pharaoh Trim"], [678, "Female"], [681, "Blade"], [710, "Small"], [710, "Large"], [710, "Super"],
  [711, "Small"], [711, "Large"], [711, "Super"], [716, "Active"], [718, "10"], [718, "10 Power Construct"],
  [718, "50 Power Construct"], [718, "Complete"], [720, "Unbound"], [741, "Pom Pom"], [741, "Pau"], [741, "Sensu"],
  [744, "Own Tempo"], [745, "Midnight"], [745, "Dusk"], [746, "School"], [773, "Fighting"], [773, "Flying"],
  [773, "Poison"], [773, "Ground"], [773, "Rock"], [773, "Bug"], [773, "Ghost"], [773, "Steel"], [773, "Fire"],
  [773, "Water"], [773, "Grass"], [773, "Electric"], [773, "Psychic"], [773, "Ice"], [773, "Dragon"], [773, "Dark"],
  [773, "Fairy"], [774, "Meteor Orange"], [774, "Meteor Yellow"], [774, "Meteor Green"], [774, "Meteor Blue"],
  [774, "Meteor Indigo"], [774, "Meteor Violet"], [774, "Core Red"], [774, "Core Orange"], [774, "Core Yellow"],
  [774, "Core Green"], [774, "Core Blue"], [774, "Core Indigo"], [774, "Core Violet"], [778, "Busted"],
  [800, "Dusk Mane"], [800, "Dawn Wings"], [800, "Ultra"], [801, "Original Color"], [845, "Gulping"],
  [845, "Gorging"], [849, "Low Key"], [854, "Antique"], [855, "Antique"], [869, "Ruby Cream"], [869, "Matcha Cream"],
  [869, "Mint Cream"], [869, "Lemon Cream"], [869, "Salted Cream"], [869, "Ruby Swirl"], [869, "Caramel Swirl"],
  [869, "Rainbow Swirl"], [875, "Noice Face"], [876, "Female"], [877, "Hangry"], [888, "Crowned Sword"],
  [889, "Crowned Shield"], [890, "Eternamax"], [892, "Rapid Strike Style"], [893, "Dada"], [898, "Ice Rider"],
  [898, "Shadow Rider"], [350, "Mega"], [12, "Mega"], [68, "Mega"], [99, "Mega"], [131, "Mega"],
  [330, "Mega"], [230, "Mega"],
];

/** Form number → [National Pokédex number, form name] */
export const EXPANSION_FORMS: Record<number, [number, string]> = Object.fromEntries(
  FORMS.map((form, i) => [EXPANSION_LAST_NATIONAL + 1 + i, form]),
);

/** A save's species number → National Pokédex number and form, or undefined if it isn't one */
export function expansionSpecies(id: number): { dex: number; form?: string } | undefined {
  if (id >= 1 && id <= EXPANSION_LAST_NATIONAL) return { dex: id };
  const form = EXPANSION_FORMS[id];
  return form && { dex: form[0], form: form[1] };
}
