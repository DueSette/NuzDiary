# Credits

NuzDiary's game data is built from these sources by the scripts in `scripts/`.
The raw downloads live in `data-source/` (not committed); the generated files are in `src/data/`.

## PokéAPI

Encounter tables, locations, species names and types, and the Pokédex (base stats, abilities,
catch rates, moves and learnsets in `src/data/dex/` and `src/data/learnsets/`, evolutions in `src/data/evolutions.json`): [PokéAPI](https://github.com/PokeAPI/pokeapi)
(`data/v2/csv`), BSD 3-Clause License, Copyright (c) 2013–2023 Paul Hallett and PokéAPI contributors.

## Sprites

Pokémon sprites (Black/White style) are not part of NuzDiary. The app downloads each one from
[PokéAPI/sprites](https://github.com/PokeAPI/sprites) the first time it's shown and caches it in
the app's data folder on your computer. The artwork belongs to Nintendo, Game Freak and Creatures Inc.

Item icons come from the same repository and are downloaded and cached the same way.

## Trainer sprites

Trainer pictures are loaded at runtime from [Pokémon Showdown](https://pokemonshowdown.com)'s
sprite collection (`play.pokemonshowdown.com/sprites/trainers/`). Only the names of the chosen
sprites are stored in `src/data/milestones/`. The artwork belongs to Nintendo, Game Freak and
Creatures Inc. and the fan artists who made Showdown's versions.

## Box art

Game covers are not part of NuzDiary either. The app downloads each one from
[libretro-thumbnails](https://github.com/libretro-thumbnails) the first time it's shown and caches
it in the app's data folder. The covers belong to Nintendo, Game Freak and Creatures Inc.

## Background artwork

The run screen's background shows each game's mascot as Ken Sugimori's official artwork, downloaded
from [PokéAPI's sprite repository](https://github.com/PokeAPI/sprites) the first time it's shown and
cached like the covers. The artwork belongs to Nintendo, Game Freak and Creatures Inc.

The home page shows each game's region map, downloaded from
[Bulbapedia's image archive](https://archives.bulbagarden.net/) the first time it's shown and cached
the same way (see `src/regionMaps.ts`). The maps belong to Nintendo, Game Freak and Creatures Inc.

## nuzlocke.app

Milestones (major battles, their order and teams) in `src/data/milestones/`, and the encounter
lists of Inclement Emerald (by BLAx501!), Rising Ruby and Sinking Sapphire (by Drayano), Radical
Red (by soupercell) and Unbound (by Skeli) in `src/data/encounters/`:
[nuzlocke.app](https://github.com/domtronn/nuzlocke.app) by Diego Ballesteros. Its licence:

```
BSD 3-Clause License

Copyright (c) 2021, Diego Ballesteros
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.```

## pret decompilations

Trainer Pokémon IVs, natures, genders and abilities for Gen 2–4 (Gold/Silver, Crystal, Ruby/Sapphire,
Emerald, FireRed/LeafGreen, Diamond/Pearl, Platinum, HeartGold/SoulSilver) are worked out from the
trainer data in the [pret](https://github.com/pret) community decompilations (pokegold, pokecrystal,
pokeruby, pokeemerald, pokefirered, pokediamond, pokeplatinum, pokeheartgold), by
`scripts/decomp-trainers.mjs`. Only the resulting values are stored in `src/data/milestones/`.

The trainers and items in each roadmap area (Red/Blue, Yellow, Gold/Silver, Crystal, Ruby/Sapphire,
Emerald, FireRed/LeafGreen, Platinum, HeartGold/SoulSilver) are read from the same projects' map
event files (plus pokered and pokeyellow) by `scripts/build-area-details.mjs`. Only the resulting
lists are stored in `src/data/area-details/`. For the ROM hacks, trainers and items by area come
from Drayano's documentation (below).

## Drayano's ROM hack documentation

Renegade Platinum, Sacred Gold / Storm Silver and Blaze Black 2 / Volt White 2 Redux encounter data,
Pokémon changes (stats, types, abilities, learnsets) and Renegade Platinum's trainer natures are parsed from Drayano's official documentation, using the copies kept in
[zhenga8533-archive](https://github.com/zhenga8533-archive)'s wiki repositories.

Pokémon and all related names are trademarks of Nintendo, Game Freak and Creatures Inc.
NuzDiary is an unofficial fan project and is not affiliated with or endorsed by them.

## Emerald Seaglass documentation

Emerald Seaglass's encounters (`src/data/encounters/emerald-seaglass.json`) and its Pokémon's
types (`src/data/dex/emerald-seaglass.json`) come from the *Pokémon Emerald Seaglass
Documentation v3.0* by Nemo622, the hack's author ([ko-fi.com/nemo622](https://ko-fi.com/nemo622)).
The PDF isn't in the repository: `scripts/build-seaglass.mjs` reads it from
`data-source/hacks/emerald-seaglass.pdf` when it's there.

Its boss teams (`src/data/milestones/emerald-seaglass.json`: each Pokémon's species and level)
come from [Mr. Walkthroughs' Emerald Seaglass walkthrough](https://mrwalkthroughs.com/pokemon-emerald-seaglass/).
Only those facts are taken. The pages aren't in the repository: `scripts/build-seaglass.mjs`
reads them from `data-source/hacks/seaglass-walkthrough/part-1.html` … `part-30.html` when
they're there.
