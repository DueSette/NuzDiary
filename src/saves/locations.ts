// The names of the places a save says each Pokémon was met, by generation. Index numbers from
// Bulbapedia's "List of locations by index number" pages (one per generation); the names are the
// games' own, with capitals as the later games write them (Slowpoke Well, not SLOWPOKE Well).
// Gen 1 saves don't record where a Pokémon was met; Gen 3's names are in gen3Locations.ts.

import { GEN3_MAP_SECTIONS, gen3LocationName } from "./gen3Locations.ts";
import type { SaveData } from "./types.ts";

/** Crystal: 1–95, numbered as the game's map sections */
const GEN2: (string | null)[] = [
  null, "New Bark Town", "Route 29", "Cherrygrove City", "Route 30", "Route 31", "Violet City", "Sprout Tower",
  "Route 32", "Ruins of Alph", "Union Cave", "Route 33", "Azalea Town", "Slowpoke Well", "Ilex Forest", "Route 34",
  "Goldenrod City", "Radio Tower", "Route 35", "National Park", "Route 36", "Route 37", "Ecruteak City", "Tin Tower",
  "Burned Tower", "Route 38", "Route 39", "Olivine City", "Lighthouse", "Battle Tower", "Route 40", "Whirl Islands",
  "Route 41", "Cianwood City", "Route 42", "Mt. Mortar", "Mahogany Town", "Route 43", "Lake of Rage", "Route 44",
  "Ice Path", "Blackthorn City", "Dragon's Den", "Route 45", "Dark Cave", "Route 46", "Silver Cave", "Pallet Town",
  "Route 1", "Viridian City", "Route 2", "Pewter City", "Route 3", "Mt. Moon", "Route 4", "Cerulean City",
  "Route 24", "Route 25", "Route 5", "Underground", "Route 6", "Vermilion City", "Diglett's Cave", "Route 7",
  "Route 8", "Route 9", "Rock Tunnel", "Route 10", "Power Plant", "Lavender Town", "Lavender Radio Tower", "Celadon City",
  "Saffron City", "Route 11", "Route 12", "Route 13", "Route 14", "Route 15", "Route 16", "Route 17",
  "Route 18", "Fuchsia City", "Route 19", "Route 20", "Seafoam Islands", "Cinnabar Island", "Route 21", "Route 22",
  "Victory Road", "Route 23", "Indigo Plateau", "Route 26", "Route 27", "Tohjo Falls", "Route 28", "Fast Ship",
];
const GEN2_SPECIAL: Record<number, string> = { 126: "In-game trade", 127: "Event" };

/** Diamond, Pearl, Platinum, HeartGold and SoulSilver share one list: 0–234 */
const GEN4: (string | null)[] = [
  null, "Twinleaf Town", "Sandgem Town", "Floaroma Town", "Solaceon Town", "Celestic Town", "Jubilife City", "Canalave City",
  "Oreburgh City", "Eterna City", "Hearthome City", "Pastoria City", "Veilstone City", "Sunyshore City", "Snowpoint City", "Pokémon League",
  "Route 201", "Route 202", "Route 203", "Route 204", "Route 205", "Route 206", "Route 207", "Route 208",
  "Route 209", "Route 210", "Route 211", "Route 212", "Route 213", "Route 214", "Route 215", "Route 216",
  "Route 217", "Route 218", "Route 219", "Route 220", "Route 221", "Route 222", "Route 223", "Route 224",
  "Route 225", "Route 226", "Route 227", "Route 228", "Route 229", "Route 230", "Oreburgh Mine", "Valley Windworks",
  "Eterna Forest", "Fuego Ironworks", "Mt. Coronet", "Spear Pillar", "Great Marsh", "Solaceon Ruins", "Victory Road (Sinnoh)", "Pal Park",
  "Amity Square", "Ravaged Path", "Floaroma Meadow", "Oreburgh Gate", "Fullmoon Island", "Sendoff Spring", "Turnback Cave", "Flower Paradise",
  "Snowpoint Temple", "Wayward Cave", "Ruin Maniac Cave", "Maniac Tunnel", "Trophy Garden", "Iron Island", "Old Chateau", "Galactic HQ",
  "Verity Lakefront", "Valor Lakefront", "Acuity Lakefront", "Spring Path", "Lake Verity", "Lake Valor", "Lake Acuity", "Newmoon Island",
  "Battle Tower", "Fight Area", "Survival Area", "Resort Area", "Stark Mountain", "Seabreak Path", "Hall of Origin", "Verity Cavern",
  "Valor Cavern", "Acuity Cavern", "Jubilife TV", "Pokétch Co.", "GTS", "Trainers' School", "Mining Museum", "Flower Shop",
  "Cycle Shop", "Contest Hall", "Poffin House", "Foreign Building", "Pokémon Day Care", "Veilstone Store", "Game Corner", "Canalave Library",
  "Vista Lighthouse", "Sunyshore Market", "Pokémon Mansion", "Footstep House", "Café", "Grand Lake", "Restaurant", "Battle Park",
  "Battle Frontier", "Battle Factory", "Battle Castle", "Battle Arcade", "Battle Hall", "Distortion World", "Global Terminal", "Villa",
  "Battleground", "Rotom's Room", "T.G. Eterna Bldg", "Iron Ruins", "Iceberg Ruins", "Rock Peak Ruins", "New Bark Town", "Cherrygrove City",
  "Violet City", "Azalea Town", "Cianwood City", "Goldenrod City", "Olivine City", "Ecruteak City", "Mahogany Town", "Lake of Rage",
  "Blackthorn City", "Mt. Silver", "Pallet Town", "Viridian City", "Pewter City", "Cerulean City", "Lavender Town", "Vermilion City",
  "Celadon City", "Fuchsia City", "Cinnabar Island", "Indigo Plateau", "Saffron City", "Route 1", "Route 2", "Route 3",
  "Route 4", "Route 5", "Route 6", "Route 7", "Route 8", "Route 9", "Route 10", "Route 11",
  "Route 12", "Route 13", "Route 14", "Route 15", "Route 16", "Route 17", "Route 18", "Route 19",
  "Route 20", "Route 21", "Route 22", "Route 23", "Route 24", "Route 25", "Route 26", "Route 27",
  "Route 28", "Route 29", "Route 30", "Route 31", "Route 32", "Route 33", "Route 34", "Route 35",
  "Route 36", "Route 37", "Route 38", "Route 39", "Route 40", "Route 41", "Route 42", "Route 43",
  "Route 44", "Route 45", "Route 46", "Route 47", "Route 48", "Diglett's Cave", "Mt. Moon", "Cerulean Cave",
  "Rock Tunnel", "Power Plant", "Safari Zone", "Seafoam Islands", "Sprout Tower", "Bell Tower", "Burned Tower", "National Park",
  "Radio Tower", "Ruins of Alph", "Union Cave", "Slowpoke Well", "Lighthouse", "Team Rocket HQ", "Ilex Forest", "Goldenrod Tunnel",
  "Mt. Mortar", "Ice Path", "Whirl Islands", "Mt. Silver Cave", "Dark Cave", "Victory Road (Kanto)", "Dragon's Den", "Tohjo Falls",
  "Viridian Forest", "Pokéathlon Dome", "S.S. Aqua", "Safari Zone Gate", "Cliff Cave", "Frontier Access", "Bellchime Trail", "Sinjoh Ruins",
  "Embedded Tower", "Pokéwalker", "Cliff Edge Gate",
];
const GEN4_SPECIAL: Record<number, string> = {
  2000: "Day-Care Couple", 2001: "Link trade", 2002: "Link trade", 2003: "Kanto", 2004: "Johto", 2005: "Hoenn",
  2006: "Sinnoh", 2008: "Distant land", 2009: "Traveling Man", 2010: "Riley", 2011: "Cynthia", 2012: "Mystery Zone",
  2013: "Mr. Pokémon", 2014: "Primo", 3000: "Lovely place", 3001: "Pokémon Ranger", 3002: "Faraway place",
};

/** Black, White, Black 2 and White 2: 0–153 */
const GEN5: (string | null)[] = [
  null, "Mystery Zone", "Faraway place", null, "Nuvema Town", "Accumula Town", "Striaton City", "Nacrene City",
  "Castelia City", "Nimbasa City", "Driftveil City", "Mistralton City", "Icirrus City", "Opelucid City", "Route 1", "Route 2",
  "Route 3", "Route 4", "Route 5", "Route 6", "Route 7", "Route 8", "Route 9", "Route 10",
  "Route 11", "Route 12", "Route 13", "Route 14", "Route 15", "Route 16", "Route 17", "Route 18",
  "Dreamyard", "Pinwheel Forest", "Desert Resort", "Relic Castle", "Cold Storage", "Chargestone Cave", "Twist Mountain", "Dragonspiral Tower",
  "Victory Road", "Lacunosa Town", "Undella Town", "Anville Town", "Pokémon League", "N's Castle", "Royal Unova", "Gear Station",
  "Battle Subway", "Musical Theater", "Black City", "White Forest", "Unity Tower", "Wellspring Cave", "Mistralton Cave", "Rumination Field",
  "Celestial Tower", "Moor of Icirrus", "Shopping Mall", "Challenger's Cave", "Poké Transfer Lab", "Giant Chasm", "Liberty Garden", "P2 Laboratory",
  "Skyarrow Bridge", "Driftveil Drawbridge", "Tubeline Bridge", "Village Bridge", "Marvelous Bridge", "Entralink", "Abundant Shrine", "Undella Bay",
  "Lostlorn Forest", "Trial Chamber", "Guidance Chamber", "Entree Forest", "Nimbasa City (Entralink)", "Driftveil City (Entralink)", "Mistralton City (Entralink)", "Icirrus City (Entralink)",
  "Opelucid City (Entralink)", "Nuvema Town (Entralink)", "White Forest (Entralink)", "Black City (Entralink)", "Cold Storage (Entralink)", "Chargestone Cave (Entralink)", "Twist Mountain (Entralink)", "Dragonspiral Tower (Entralink)",
  "Giant Chasm (Entralink)", "Driftveil Drawbridge (Entralink)", "Tubeline Bridge (Entralink)", "Village Bridge (Entralink)", "Marvelous Bridge (Entralink)", "Route 5 (Entralink)", "Route 6 (Entralink)", "Route 7 (Entralink)",
  "Route 8 (Entralink)", "Route 9 (Entralink)", "Route 11 (Entralink)", "Route 12 (Entralink)", "Route 13 (Entralink)", "Route 14 (Entralink)", "Route 15 (Entralink)", "Route 16 (Entralink)",
  "Lacunosa Town (Entralink)", "Undella Town (Entralink)", "Accumula Gate", "Undella Gate", "Nacrene Gate", "Castelia Gate", "Nimbasa Gate", "Opelucid Gate",
  "Black Gate", "White Gate", "Bridge Gate", "Route Gate", "Abyssal Ruins", "Aspertia City", "Virbank City", "Humilau City",
  "Pokéstar Studios", "Join Avenue", "Floccesy Town", "Lentimas Town", "Route 19", "Route 20", "Route 21", "Route 22",
  "Route 23", "Castelia Sewers", "Floccesy Ranch", "Virbank Complex", "Reversal Mountain", "Strange House", "Victory Road", "Plasma Frigate",
  "Relic Passage", "Clay Tunnel", null, "White Treehollow", "Black Tower", "Seaside Cave", "Cave of Being", "Hidden Grotto",
  "Marine Tube", "Virbank Gate", "Aspertia Gate", "Nature Preserve", "Medal Office", "Underground Ruins", "Rock Peak Chamber", "Iceberg Chamber",
  "Iron Chamber", "Pledge Grove",
];
const GEN5_SPECIAL: Record<number, string> = {
  30002: "Link trade", 30003: "Link trade", 30004: "Kanto", 30005: "Johto", 30006: "Hoenn", 30007: "Sinnoh",
  30008: "Distant land", 30014: "Entralink", 30015: "Pokémon Dream Radar", 40001: "Lovely place", 40002: "Faraway place",
  40070: "Pokémon Ranger", 40073: "Pokémon Dream World", 60001: "Stranger", 60002: "Day-Care Couple",
};

/**
 * X, Y, Omega Ruby and Alpha Sapphire. Even numbers are places; an odd number is a part of the
 * place before it (9 is Route 1's Vaniville Pathway), written "Route 1 (Vaniville Pathway)".
 */
const GEN6: Record<number, string> = {
  2: "Mystery Zone", 4: "Faraway place", 6: "Vaniville Town", 8: "Route 1", 9: "Vaniville Pathway", 10: "Aquacorde Town",
  12: "Route 2", 13: "Avance Trail", 14: "Santalune Forest", 16: "Route 3", 17: "Ouvert Way", 18: "Santalune City",
  20: "Route 4", 21: "Parterre Way", 22: "Lumiose City", 24: "Prism Tower", 26: "Lysandre Labs", 28: "Route 5",
  29: "Versant Road", 30: "Camphrier Town", 32: "Shabboneau Castle", 34: "Route 6", 35: "Palais Lane", 36: "Parfum Palace",
  38: "Route 7", 39: "Rivière Walk", 40: "Cyllage City", 42: "Route 8", 43: "Muraille Coast", 44: "Ambrette Town",
  46: "Route 9", 47: "Spikes Passage", 48: "Battle Chateau", 50: "Route 10", 51: "Menhir Trail", 52: "Geosenge Town",
  54: "Route 11", 55: "Miroir Way", 56: "Reflection Cave", 58: "Shalour City", 60: "Tower of Mastery", 62: "Route 12",
  63: "Fourrage Road", 64: "Coumarine City", 66: "Route 13", 67: "Lumiose Badlands", 68: "Route 14", 69: "Laverre Nature Trail",
  70: "Laverre City", 72: "Poké Ball Factory", 74: "Route 15", 75: "Brun Way", 76: "Dendemille Town", 78: "Route 16",
  79: "Mélancolie Path", 82: "Frost Cavern", 84: "Route 17", 85: "Mamoswine Road", 86: "Anistar City", 88: "Route 18",
  89: "Vallée Étroite Way", 90: "Couriway Town", 92: "Route 19", 93: "Grande Vallée Way", 94: "Snowbelle City", 96: "Route 20",
  97: "Winding Woods", 98: "Pokémon Village", 100: "Route 21", 101: "Dernière Way", 102: "Route 22", 103: "Détourner Way",
  104: "Victory Road (Kalos)", 106: "Pokémon League (Kalos)", 108: "Kiloude City", 110: "Battle Maison", 112: "Azure Bay",
  114: "Dendemille Gate", 116: "Couriway Gate", 118: "Ambrette Gate", 120: "Lumiose Gate", 122: "Shalour Gate", 124: "Coumarine Gate",
  126: "Laverre Gate", 128: "Anistar Gate", 130: "Snowbelle Gate", 132: "Glittering Cave", 134: "Connecting Cave", 135: "Zubat Roost",
  136: "Kalos Power Plant", 138: "Team Flare Secret HQ", 140: "Terminus Cave", 142: "Lost Hotel", 144: "Chamber of Emptiness",
  146: "Sea Spirit's Den", 148: "Friend Safari", 150: "Blazing Chamber", 152: "Flood Chamber", 154: "Ironworks Chamber",
  156: "Dragonmark Chamber", 158: "Radiant Chamber", 160: "Pokémon League Gate", 162: "Lumiose Station", 164: "Kiloude Station",
  166: "Ambrette Aquarium", 168: "Unknown Dungeon", 170: "Littleroot Town", 172: "Oldale Town", 174: "Dewford Town",
  176: "Lavaridge Town", 178: "Fallarbor Town", 180: "Verdanturf Town", 182: "Pacifidlog Town", 184: "Petalburg City",
  186: "Slateport City", 188: "Mauville City", 190: "Rustboro City", 192: "Fortree City", 194: "Lilycove City", 196: "Mossdeep City",
  198: "Sootopolis City", 200: "Ever Grande City", 202: "Pokémon League (Hoenn)", 204: "Route 101", 206: "Route 102",
  208: "Route 103", 210: "Route 104", 212: "Route 105", 214: "Route 106", 216: "Route 107", 218: "Route 108", 220: "Route 109",
  222: "Route 110", 224: "Route 111", 226: "Route 112", 228: "Route 113", 230: "Route 114", 232: "Route 115", 234: "Route 116",
  236: "Route 117", 238: "Route 118", 240: "Route 119", 242: "Route 120", 244: "Route 121", 246: "Route 122", 248: "Route 123",
  250: "Route 124", 252: "Route 125", 254: "Route 126", 256: "Route 127", 258: "Route 128", 260: "Route 129", 262: "Route 130",
  264: "Route 131", 266: "Route 132", 268: "Route 133", 270: "Route 134", 272: "Meteor Falls", 274: "Rusturf Tunnel",
  276: "Inside of Truck", 278: "Desert Ruins", 280: "Granite Cave", 282: "Petalburg Woods", 284: "Mt. Chimney", 286: "Jagged Pass",
  288: "Fiery Path", 290: "Mt. Pyre", 292: "Team Aqua Hideout", 294: "Seafloor Cavern", 296: "Cave of Origin",
  298: "Victory Road (Hoenn)", 300: "Shoal Cave", 302: "New Mauville", 304: "Sea Mauville", 306: "Island Cave", 308: "Ancient Tomb",
  310: "Sealed Chamber", 312: "Scorched Slab", 314: "Team Magma Hideout", 316: "Sky Pillar", 318: "Battle Resort",
  320: "Southern Island", 322: "S.S. Tidal", 324: "Safari Zone", 326: "Mirage Forest", 328: "Mirage Cave", 330: "Mirage Island",
  332: "Mirage Mountain", 334: "Trackless Forest", 336: "Pathless Plain", 338: "Nameless Cavern", 340: "Fabled Cave",
  342: "Gnarled Den", 344: "Crescent Isle", 346: "Secret Islet", 348: "Soaring in the sky", 350: "Secret Shore",
  352: "Secret Meadow", 354: "Secret Base",
};

/** Sun, Moon, Ultra Sun and Ultra Moon, numbered like Gen 6 (odd numbers are parts of places) */
const GEN7: Record<number, string> = {
  2: "Mystery Zone", 4: "Faraway place", 6: "Route 1", 7: "Hau'oli Outskirts", 8: "Route 1", 10: "Route 3", 12: "Route 2",
  14: "Kala'e Bay", 16: "Melemele Sea", 18: "Hau'oli City", 19: "Beachfront", 20: "Hau'oli City", 21: "Shopping District",
  22: "Hau'oli City", 23: "Marina", 24: "Iki Town", 26: "Mahalo Trail", 28: "Mahalo Trail", 29: "Plank Bridge",
  30: "Ruins of Conflict", 32: "Ruins of Conflict", 34: "Ten Carat Hill", 36: "Ten Carat Hill", 37: "Farthest Hollow",
  38: "Hau'oli Cemetery", 40: "Melemele Meadow", 42: "Seaward Cave", 44: "Berry Fields", 46: "Verdant Cavern", 47: "Trial Site",
  48: "Verdant Cavern", 49: "Totem's Den", 50: "Route 4", 52: "Route 5", 54: "Route 6", 56: "Route 7", 58: "Route 8",
  60: "Route 9", 62: "Hano Grand Resort", 64: "Hano Beach", 66: "Akala Meadow", 68: "Paniola Town", 70: "Heahea City",
  72: "Konikoni City", 74: "Royal Avenue", 76: "Memorial Hill", 78: "Paniola Ranch", 82: "Wela Volcano Park",
  84: "Wela Volcano Park", 85: "Totem's Den", 86: "Brooklet Hill", 88: "Brooklet Hill", 89: "Totem's Den", 90: "Lush Jungle",
  92: "Ruins of Life", 94: "Akala Outskirts", 100: "Diglett's Tunnel", 102: "Hano Grand Resort", 104: "Battle Royal Dome",
  106: "Route 10", 108: "Route 11", 110: "Ula'ula Beach", 112: "Route 13", 114: "Tapu Village", 116: "Route 15",
  118: "Route 16", 120: "Route 17", 122: "Route 12", 124: "Haina Desert", 126: "Route 14", 128: "Ula'ula Meadow",
  130: "Po Town", 132: "Malie City", 134: "Malie Garden", 136: "Mount Hokulani", 138: "Blush Mountain",
  140: "Ruins of Abundance", 142: "Lake of the Sunne", 144: "Lake of the Moone", 146: "Mount Lanakila", 148: "Shady House",
  150: "Thrifty Megamart", 151: "Abandoned Site", 152: "Hokulani Observatory", 154: "Pokémon League", 156: "Poni Meadow",
  158: "Poni Wilds", 160: "Ancient Poni Path", 162: "Poni Breaker Coast", 164: "Poni Grove", 166: "Poni Plains",
  168: "Poni Coast", 170: "Poni Gauntlet", 172: "Seafolk Village", 174: "Vast Poni Canyon", 176: "Altar of the Sunne",
  178: "Altar of the Moone", 180: "Ruins of Hope", 182: "Resolution Cave", 184: "Exeggutor Island", 186: "Battle Tree",
  188: "Aether Paradise", 190: "Ultra Deep Sea", 192: "Malie City", 193: "Outer Cape", 198: "Big Wave Beach",
  200: "Sandy Cave", 202: "Heahea Beach", 204: "Poni Beach", 206: "Ultra Megalopolis", 208: "Megalo Tower", 210: "Ultra Plant",
  212: "Ultra Crater", 214: "Ultra Desert", 216: "Ultra Forest", 218: "Ultra Jungle", 220: "Ultra Ruin", 222: "Ultra Space Wilds",
  224: "Team Rocket's Castle", 226: "Plains Grotto", 228: "Pikachu Valley", 230: "Route 1", 231: "Trainers' School",
  232: "Dividing Peak Tunnel",
};
/** Where Sun and Moon name a place differently from Ultra Sun and Ultra Moon */
const SUN_MOON_NAMES: Record<number, string> = { 110: "Secluded Shore", 190: "Ultra Space" };
/** Gen 7's island names (194–197) aren't parts of the place before them */
const GEN7_ISLANDS: Record<number, string> = { 194: "Melemele Island", 195: "Akala Island", 196: "Ula'ula Island", 197: "Poni Island" };

/** Gen 6 and 7's trades, gifts and transfers */
const THREEDS_SPECIAL: Record<number, string> = {
  30001: "Link trade", 30002: "Link trade", 30003: "Kanto", 30004: "Johto", 30005: "Hoenn", 30006: "Sinnoh",
  30007: "Distant land", 30009: "Unova", 30010: "Kalos", 30011: "Pokémon Link", 30012: "Pokémon GO", 30013: "Kanto",
  30014: "Hoenn", 30015: "Alola", 30016: "Poké Pelago", 30017: "Johto", 60001: "Stranger", 60002: "Day Care",
  60003: "Treasure hunter", 60004: "Old hot-springs visitor",
};

/** Gen 6 and 7: an odd number names a part of the place numbered just before it */
function threeDsName(places: Record<number, string>, id: number): string | undefined {
  const name = places[id];
  if (!name || id % 2 === 0) return name;
  const place = places[id - 1];
  return place ? `${place} (${name})` : name;
}

/** Event distributions are numbered by year and kind (movies, festivals...): just "Event" */
const isEvent = (id: number, from: number) => id >= from && id < from + 10000;

/** The name of the place a save says a Pokémon was met, or undefined if it doesn't say or we don't know it */
export function locationName(save: Pick<SaveData, "generation" | "version">, id: number): string | undefined {
  switch (save.generation) {
    case 2:
      return GEN2[id] ?? GEN2_SPECIAL[id];
    case 3:
      return gen3LocationName(id);
    case 4:
      return GEN4[id] ?? GEN4_SPECIAL[id] ?? (isEvent(id, 3000) ? "Event" : undefined);
    case 5:
      if (id === 36 && save.version === "black2-white2") return "PWT";
      if (id === 60003) return save.version === "black2-white2" ? "Pokémon Breeder" : "Treasure Hunter";
      return GEN5[id] ?? GEN5_SPECIAL[id] ?? (isEvent(id, 40000) ? "Event" : undefined);
    case 6:
      if (save.version === "x-y" && id === 60002) return "Day-Care Couple";
      return threeDsName(GEN6, id) ?? THREEDS_SPECIAL[id] ?? (isEvent(id, 40000) ? "Event" : undefined);
    case 7:
      if (save.version === "sun-moon" && SUN_MOON_NAMES[id]) return SUN_MOON_NAMES[id];
      if (id === 60002) return "Nursery";
      return GEN7_ISLANDS[id] ?? threeDsName(GEN7, id) ?? THREEDS_SPECIAL[id] ?? (isEvent(id, 40000) ? "Event" : undefined);
    default:
      return undefined;
  }
}

/**
 * Every named place a generation's saves can record, as [number, name], for listing the places a
 * game has (see data/hatchSpots.ts). Gen 6 and 7 give only whole places, not their parts.
 */
export function generationPlaces(generation: number): [number, string][] {
  const fromList = (list: (string | null)[]) =>
    list.flatMap((name, id): [number, string][] => (name ? [[id, name]] : []));
  const fromRecord = (places: Record<number, string>) =>
    Object.entries(places)
      .map(([id, name]): [number, string] => [Number(id), name])
      .filter(([id]) => id % 2 === 0);
  switch (generation) {
    case 2:
      return fromList(GEN2);
    case 3:
      return fromList(GEN3_MAP_SECTIONS);
    case 4:
      return fromList(GEN4);
    case 5:
      return fromList(GEN5);
    case 6:
      return fromRecord(GEN6);
    case 7:
      return fromRecord(GEN7);
    default:
      return [];
  }
}
