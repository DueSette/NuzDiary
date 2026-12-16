import { Modal } from "./Modal";

/** Who made what NuzDiary uses. The full list, with licences, is CREDITS.md in the repository. */
const SOURCES: { name: string; url: string; what: string }[] = [
  { name: "PokéAPI", url: "https://pokeapi.co", what: "Pokédex, encounters, moves and learnsets (BSD 3-Clause); Pokémon sprites, item icons and official artwork, downloaded when shown" },
  { name: "Pokémon Showdown", url: "https://pokemonshowdown.com", what: "Trainer sprites, downloaded when shown" },
  { name: "libretro-thumbnails", url: "https://github.com/libretro-thumbnails", what: "Game covers, downloaded when shown" },
  { name: "pret", url: "https://github.com/pret", what: "The community decompilations: trainer teams, IVs and natures, and each area's trainers and items for Gen 1–4" },
  { name: "nuzlocke.app by Diego Ballesteros", url: "https://github.com/domtronn/nuzlocke.app", what: "Major battles and their teams, and some ROM hacks' encounters (BSD 3-Clause)" },
  { name: "Drayano", url: "https://github.com/zhenga8533-archive", what: "Renegade Platinum, Sacred Gold / Storm Silver, Blaze Black 2 / Volt White 2 Redux, Rising Ruby / Sinking Sapphire and their documentation" },
  { name: "BuffelSaft", url: "https://github.com/BuffelSaft/pokeemerald", what: "Inclement Emerald, its trainer and item documents, and its wild encounters (from its source)" },
  { name: "KinglerChamp's Vanilla Nuzlocke Calc", url: "https://www.kinglercalc.com/", what: "the damage calc the official games' trainer buttons open, and its trainer lists, read to find each trainer" },
  { name: "Nemo622", url: "https://ko-fi.com/nemo622", what: "Emerald Seaglass and its documentation" },
  { name: "Mr. Walkthroughs", url: "https://mrwalkthroughs.com/pokemon-emerald-seaglass/", what: "Emerald Seaglass boss teams" },
  { name: "soupercell and Skeli", url: "https://github.com/domtronn/nuzlocke.app", what: "Radical Red and Unbound" },
  { name: "dekzeh", url: "https://github.com/dekzeh/calc", what: "Run & Bun, its boss sets (from dekzeh's calc, MIT) and its Pokémon Locations sheet" },
  { name: "ydarissep", url: "https://github.com/ydarissep/Unbound-Pokedex", what: "Unbound's data-mined wild encounters" },
  { name: "The Pokémon Unbound Trainers Doc's authors", url: "https://docs.google.com/spreadsheets/d/1pLTQKQkWTnSkev4_kcjHbY0AkBujbTUDybxXFNZ_aVY", what: "Unbound's boss teams on Difficult, Expert and Insane" },
  { name: "Bulbapedia", url: "https://bulbapedia.bulbagarden.net", what: "Location index lists for reading save files (CC BY-NC-SA 2.5)" },
];

export function Credits({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Credits" backLabel="Runs" onClose={onClose} className="credits">
      <p>
        NuzDiary is an unofficial, non-commercial fan project. It isn't affiliated with or endorsed by Nintendo, Game Freak,
        Creatures Inc. or The Pokémon Company; Pokémon and all related names are their trademarks. It contains no ROMs or game
        files, and the artwork it shows is downloaded from the sites below and belongs to its owners.
      </p>
      <p>Only facts (names, numbers, levels) are taken from these sources. Thank you to everyone who made them:</p>
      <ul className="credits-list">
        {SOURCES.map((source) => (
          <li key={source.name}>
            <a href={source.url} target="_blank" rel="noreferrer">
              {source.name}
            </a>
            <span>{source.what}</span>
          </li>
        ))}
      </ul>
      <p className="credits-note">
        NuzDiary's code is under the MIT licence. The full list of sources and their licences is in CREDITS.md. Made one of these
        and want it credited differently, or removed? Open an issue on the repository or write to 
        <a href="mailto:contact@nuzdiary.simplelogin.com">contact@nuzdiary.simplelogin.com</a>, and it will be done.
      </p>
    </Modal>
  );
}
