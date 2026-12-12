// Reading a save file the player picked or dropped: works out which generation it is from and
// hands it to that generation's parser.
//
// Only emulator saves (.sav, .srm) of the cartridge's RAM are read. Emulator save states (.ss0,
// .state...) are snapshots of the whole console and aren't supported: save in-game instead.

import { GEN1_SAVE_SIZE, isGen1Save, parseGen1 } from "./gen1.ts";
import { gen2Layout, parseGen2 } from "./gen2.ts";
import { GEN3_SAVE_SIZE, gen3Slot, parseGen3 } from "./gen3.ts";
import { SaveError, type SaveData } from "./types.ts";

export { SaveError };
export type { SaveData, SavePokemon, SavePlace } from "./types.ts";

export function parseSave(file: Uint8Array): SaveData {
  // Game Boy Advance: 128 KB of flash (emulators may add the clock after it)
  if (file.length >= GEN3_SAVE_SIZE && file.length < GEN3_SAVE_SIZE + 0x100) {
    const flash = file.subarray(0, GEN3_SAVE_SIZE);
    if (gen3Slot(flash)) return parseGen3(flash);
  }
  // Game Boy emulators may append the clock (Gen 2) after the 32 KB: only the 32 KB matter.
  if (file.length >= GEN1_SAVE_SIZE && file.length < GEN1_SAVE_SIZE + 0x100) {
    const ram = file.subarray(0, GEN1_SAVE_SIZE);
    // Gen 2 first: its checks (a magic byte and a 16-bit checksum) are stricter than Gen 1's.
    if (gen2Layout(ram)) return parseGen2(ram);
    if (isGen1Save(ram)) return parseGen1(ram);
  }
  throw new SaveError(
    "NuzDiary can't read this file yet. It reads in-game saves (.sav, .srm) from Red, Blue and Yellow to Emerald, FireRed and LeafGreen; " +
      "save states from emulators aren't supported, so save in the game instead.",
  );
}
