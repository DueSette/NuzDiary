// ROM hacks NuzDiary has encounter data for.
//
// To add one:
// 1. Make src/data/encounters/<id>.json from the hack's documentation, in the same format as
//    the official games (see EncounterData in encounterData.ts), with areas in story order.
//    Drayano's hacks are parsed from their docs by scripts/build-hacks.mjs.
// 2. Add an entry below. Runs on its base game can then pick it as their encounter data.

export interface RomHack {
  /** Also the name of its data file: src/data/encounters/<id>.json */
  id: string;
  name: string;
  /** The official game it's built on, a `Game.id` from games.ts */
  baseGameId: string;
  /** Highest generation of Pokémon it includes, for species suggestions */
  generation: number;
  /** Link to the documentation the data was taken from */
  docsUrl: string;
}

const RP_DOCS = "https://github.com/zhenga8533-archive/renegade-platinum-wiki/tree/main/data/documentation";
const SGSS_DOCS = "https://github.com/zhenga8533-archive/sgss-wiki/tree/main/data/documentation";
const REDUX_DOCS = "https://github.com/zhenga8533-archive/bbvw2-redux-wiki/tree/main/data/documentation";

export const ROM_HACKS: RomHack[] = [
  { id: "renegade-platinum", name: "Renegade Platinum", baseGameId: "platinum", generation: 4, docsUrl: RP_DOCS },
  { id: "sacred-gold", name: "Sacred Gold", baseGameId: "heartgold", generation: 4, docsUrl: SGSS_DOCS },
  { id: "storm-silver", name: "Storm Silver", baseGameId: "soulsilver", generation: 4, docsUrl: SGSS_DOCS },
  { id: "blaze-black-2-redux", name: "Blaze Black 2 Redux", baseGameId: "black2", generation: 5, docsUrl: REDUX_DOCS },
  { id: "volt-white-2-redux", name: "Volt White 2 Redux", baseGameId: "white2", generation: 5, docsUrl: REDUX_DOCS },
];

export function findHack(id: string | undefined): RomHack | undefined {
  return ROM_HACKS.find((hack) => hack.id === id);
}

export function hacksForGame(gameId: string): RomHack[] {
  return ROM_HACKS.filter((hack) => hack.baseGameId === gameId);
}
