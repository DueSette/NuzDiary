// Where Gen 3 Pokémon were met: the save keeps a map-section number (pret's MAPSEC_* constants,
// from pokeemerald's src/data/region_map/region_map_sections.json). Ruby, Sapphire, Emerald,
// FireRed and LeafGreen share the numbering: Hoenn first, then Kanto and the Sevii Islands.
// Hacks built on these games usually keep it, adding their own places after it.

/** Index = map section number; null for the one the game fills in at run time */
export const GEN3_MAP_SECTIONS: (string | null)[] = [
  "Littleroot Town", "Oldale Town", "Dewford Town", "Lavaridge Town", "Fallarbor Town", "Verdanturf Town",
  "Pacifidlog Town", "Petalburg City", "Slateport City", "Mauville City", "Rustboro City", "Fortree City",
  "Lilycove City", "Mossdeep City", "Sootopolis City", "Ever Grande City", "Route 101", "Route 102",
  "Route 103", "Route 104", "Route 105", "Route 106", "Route 107", "Route 108",
  "Route 109", "Route 110", "Route 111", "Route 112", "Route 113", "Route 114",
  "Route 115", "Route 116", "Route 117", "Route 118", "Route 119", "Route 120",
  "Route 121", "Route 122", "Route 123", "Route 124", "Route 125", "Route 126",
  "Route 127", "Route 128", "Route 129", "Route 130", "Route 131", "Route 132",
  "Route 133", "Route 134", "Route 124 (underwater)", "Route 126 (underwater)", "Route 127 (underwater)", "Route 128 (underwater)",
  "Sootopolis City (underwater)", "Granite Cave", "Mt. Chimney", "Safari Zone", "Battle Frontier", "Petalburg Woods",
  "Rusturf Tunnel", "Abandoned Ship", "New Mauville", "Meteor Falls", "Meteor Falls", "Mt. Pyre",
  "Aqua Hideout", "Shoal Cave", "Seafloor Cavern", "Seafloor Cavern (underwater)", "Victory Road", "Mirage Island",
  "Cave of Origin", "Southern Island", "Fiery Path", "Fiery Path", "Jagged Pass", "Jagged Pass",
  "Sealed Chamber", "Sealed Chamber (underwater)", "Scorched Slab", "Island Cave", "Desert Ruins", "Ancient Tomb",
  "Inside of Truck", "Sky Pillar", "Secret Base", null, "Pallet Town", "Viridian City",
  "Pewter City", "Cerulean City", "Lavender Town", "Vermilion City", "Celadon City", "Fuchsia City",
  "Cinnabar Island", "Indigo Plateau", "Saffron City", "Route 4", "Route 10", "Route 1",
  "Route 2", "Route 3", "Route 4", "Route 5", "Route 6", "Route 7",
  "Route 8", "Route 9", "Route 10", "Route 11", "Route 12", "Route 13",
  "Route 14", "Route 15", "Route 16", "Route 17", "Route 18", "Route 19",
  "Route 20", "Route 21", "Route 22", "Route 23", "Route 24", "Route 25",
  "Viridian Forest", "Mt. Moon", "S.S. Anne", "Underground Path", "Underground Path", "Diglett's Cave",
  "Victory Road", "Rocket Hideout", "Silph Co.", "Pokémon Mansion", "Safari Zone", "Pokémon League",
  "Rock Tunnel", "Seafoam Islands", "Pokémon Tower", "Cerulean Cave", "Power Plant", "One Island",
  "Two Island", "Three Island", "Four Island", "Five Island", "Seven Island", "Six Island",
  "Kindle Road", "Treasure Beach", "Cape Brink", "Bond Bridge", "Three Isle Port", "Sevii Isle 6",
  "Sevii Isle 7", "Sevii Isle 8", "Sevii Isle 9", "Resort Gorgeous", "Water Labyrinth", "Five Isle Meadow",
  "Memorial Pillar", "Outcast Island", "Green Path", "Water Path", "Ruin Valley", "Trainer Tower",
  "Canyon Entrance", "Sevault Canyon", "Tanoby Ruins", "Sevii Isle 22", "Sevii Isle 23", "Sevii Isle 24",
  "Navel Rock", "Mt. Ember", "Berry Forest", "Icefall Cave", "Rocket Warehouse", "Trainer Tower",
  "Dotted Hole", "Lost Cave", "Pattern Bush", "Altering Cave", "Tanoby Chambers", "Three Isle Path",
  "Tanoby Key", "Birth Island", "Monean Chamber", "Liptoo Chamber", "Weepth Chamber", "Dilford Chamber",
  "Scufib Chamber", "Rixy Chamber", "Viapois Chamber", "Ember Spa", "Special Area", "Aqua Hideout",
  "Magma Hideout", "Mirage Tower", "Birth Island", "Faraway Island", "Artisan Cave", "Marine Cave",
  "Marine Cave (underwater)", "Terra Cave", "Route 105 (underwater)", "Route 125 (underwater)", "Route 129 (underwater)", "Desert Underpass",
  "Altering Cave", "Navel Rock", "Trainer Hill",
  // Inclement Emerald's own places (BuffelSaft/pokeemerald, include/constants/region_map_sections.h).
  // The original games stop at Trainer Hill, so no other save has these numbers on a Pokémon.
  // MAPSEC_VERDANTURF_MEADOW is the area nuzlocke.app and the roadmap call Verdanturf Glade.
  "Seaspray Cave", "Ember Path", "Ashen Woods", "Sandstrewn Ruins", "Dewford Meadow", "Dewford Manor",
  "Verdanturf Glade",
];

/** Met-location numbers that aren't places */
export const GEN3_SPECIAL_LOCATIONS: Record<number, string> = {
  254: "In-game trade",
  255: "Fateful encounter",
};

export function gen3LocationName(id: number): string | undefined {
  return GEN3_MAP_SECTIONS[id] ?? GEN3_SPECIAL_LOCATIONS[id];
}
