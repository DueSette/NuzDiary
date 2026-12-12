// Species numbers in hacks built on the pokeemerald "pokemon_expansion" branches (Dizzy Egg's, later
// RHH's pokeemerald-expansion), such as Inclement Emerald. Unlike the original games, whose
// internal order puts Hoenn's Pokémon after 25 unused slots, they number species 1–809 in
// National Pokédex order, then alternate forms. Forms are from include/constants/species.h in
// DizzyEggg/pokeemerald's pokemon_expansion branch; other versions of the branch may number
// them differently, so a form can come out as the wrong one there (never as a made-up species).

/** ROM hacks (ids in src/data/hacks.ts) whose saves use this numbering */
export const EXPANSION_HACKS = new Set(["inclement-emerald"]);

/** The last species numbered in National Pokédex order (Melmetal) */
export const EXPANSION_LAST_NATIONAL = 809;

/** Form number → [National Pokédex number, form name] */
export const EXPANSION_FORMS: Record<number, [number, string]> = {
  810: [181, "Mega"], 811: [3, "Mega"], 812: [6, "Mega X"], 813: [6, "Mega Y"], 814: [150, "Mega X"], 815: [150, "Mega Y"],
  816: [257, "Mega"], 817: [308, "Mega"], 818: [229, "Mega"], 819: [306, "Mega"], 820: [354, "Mega"], 821: [248, "Mega"],
  822: [212, "Mega"], 823: [127, "Mega"], 824: [142, "Mega"], 825: [448, "Mega"], 826: [460, "Mega"], 827: [9, "Mega"],
  828: [115, "Mega"], 829: [130, "Mega"], 830: [359, "Mega"], 831: [65, "Mega"], 832: [214, "Mega"], 833: [303, "Mega"],
  834: [310, "Mega"], 835: [445, "Mega"], 836: [381, "Mega"], 837: [380, "Mega"], 838: [260, "Mega"], 839: [254, "Mega"],
  840: [302, "Mega"], 841: [334, "Mega"], 842: [475, "Mega"], 843: [531, "Mega"], 844: [319, "Mega"], 845: [80, "Mega"],
  846: [208, "Mega"], 847: [18, "Mega"], 848: [362, "Mega"], 849: [719, "Mega"], 850: [376, "Mega"], 851: [384, "Mega"],
  852: [323, "Mega"], 853: [428, "Mega"], 854: [373, "Mega"], 855: [15, "Mega"], 856: [94, "Mega"], 857: [282, "Mega"],
  858: [412, "Sandy Cloak"], 859: [412, "Trash Cloak"], 860: [413, "Sandy Cloak"], 861: [413, "Trash Cloak"],
  862: [479, "Heat"], 863: [479, "Wash"], 864: [479, "Frost"], 865: [479, "Fan"], 866: [479, "Mow"],
  867: [646, "Black"], 868: [646, "White"], 869: [678, "Female"],
  870: [19, "Alolan"], 871: [20, "Alolan"], 872: [26, "Alolan"], 873: [27, "Alolan"], 874: [28, "Alolan"],
  875: [37, "Alolan"], 876: [38, "Alolan"], 877: [50, "Alolan"], 878: [51, "Alolan"], 879: [52, "Alolan"],
  880: [53, "Alolan"], 881: [74, "Alolan"], 882: [75, "Alolan"], 883: [76, "Alolan"], 884: [88, "Alolan"],
  885: [89, "Alolan"], 886: [103, "Alolan"], 887: [105, "Alolan"], 888: [382, "Primal"], 889: [383, "Primal"],
  890: [492, "Sky"], 891: [487, "Origin"], 892: [555, "Zen"], 893: [641, "Therian"], 894: [642, "Therian"],
  895: [645, "Therian"], 896: [648, "Pirouette"], 897: [681, "Blade"], 898: [720, "Unbound"], 899: [774, "Core"],
  900: [746, "School"], 901: [778, "Busted"], 902: [745, "Midnight"], 903: [745, "Dusk"], 904: [718, "10%"],
  905: [718, "Complete"],
};

/** A save's species number → National Pokédex number and form, or undefined if it isn't one */
export function expansionSpecies(id: number): { dex: number; form?: string } | undefined {
  if (id >= 1 && id <= EXPANSION_LAST_NATIONAL) return { dex: id };
  const form = EXPANSION_FORMS[id];
  return form && { dex: form[0], form: form[1] };
}
