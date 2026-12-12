// Reading a save file the player picked or dropped: works out which generation it is from and
// hands it to that generation's parser.
//
// Only saves of the cartridge's memory are read: emulators' .sav, .srm and .dsv, or dumps from a
// DS flashcart's SD card. Emulator save states (.ss0,
// .state...) are snapshots of the whole console and aren't supported: save in-game instead.

import { GEN1_SAVE_SIZE, isGen1Save, parseGen1 } from "./gen1.ts";
import { gen2Layout, parseGen2 } from "./gen2.ts";
import { GEN3_SAVE_SIZE, gen3Slot, parseGen3 } from "./gen3.ts";
import { GEN4_SAVE_SIZE, gen4Layout, parseGen4 } from "./gen4.ts";
import { gen5Layout, parseGen5 } from "./gen5.ts";
import { parse3ds, threeDsSave } from "./threeds.ts";
import { SaveError, type SaveData, type SaveHint } from "./types.ts";

export { SaveError };
export type { SaveData, SaveHint, SavePokemon, SavePlace } from "./types.ts";

/**
 * `hint`: the run's game and ROM hack, for what a save can't tell itself: Emerald hacks can look
 * like Ruby/Sapphire, and some hacks number their species differently.
 */
export function parseSave(file: Uint8Array, hint?: SaveHint): SaveData {
  // Nintendo DS: 512 KB. DeSmuME's .dsv files add a 122-byte footer after it.
  if (file.length >= GEN4_SAVE_SIZE && file.length < GEN4_SAVE_SIZE + 0x100) {
    const ds = file.subarray(0, GEN4_SAVE_SIZE);
    if (gen4Layout(ds)) return parseGen4(ds);
    if (gen5Layout(ds)) return parseGen5(ds);
  }
  // Game Boy Advance: 128 KB of flash (emulators may add the clock after it)
  if (file.length >= GEN3_SAVE_SIZE && file.length < GEN3_SAVE_SIZE + 0x100) {
    const flash = file.subarray(0, GEN3_SAVE_SIZE);
    if (gen3Slot(flash)) return parseGen3(flash, hint);
  }
  // Game Boy emulators may append the clock (Gen 2) after the 32 KB: only the 32 KB matter.
  if (file.length >= GEN1_SAVE_SIZE && file.length < GEN1_SAVE_SIZE + 0x100) {
    const ram = file.subarray(0, GEN1_SAVE_SIZE);
    // Gen 2 first: its checks (a magic byte and a 16-bit checksum) are stricter than Gen 1's.
    if (gen2Layout(ram)) return parseGen2(ram);
    if (isGen1Save(ram)) return parseGen1(ram);
  }
  // 3DS: the decrypted "main" file, found by its block table
  if (threeDsSave(file)) return parse3ds(file);
  throw new SaveError(
    "NuzDiary can't read this file yet. It reads in-game saves (.sav, .srm) from Red, Blue and Yellow to Ultra Sun and Ultra Moon (for 3DS games, the decrypted main file); " +
      "save states from emulators aren't supported, so save in the game instead.",
  );
}
