# Credits

NuzDiary is an unofficial, non-commercial fan project. It isn't affiliated with or endorsed by
Nintendo, Game Freak, Creatures Inc. or The Pokémon Company. Pokémon and all related names are
their trademarks. NuzDiary contains no ROMs and no game files, and doesn't bundle any of their
artwork: sprites, covers and artwork are downloaded at runtime from the sites below.

NuzDiary's own code is under the MIT licence (`LICENSE`). Its game data is built from the sources
below by the scripts in `scripts/`, and keeps their terms. Only facts are taken from them (names,
numbers, levels, who stands where); none of their text or images is copied. The raw downloads live
in `data-source/` (not committed); the generated files are in `src/data/`.

If you made one of these sources and want something credited differently, or removed, open an
issue on the repository or write to contact@nuzdiary.simplelogin.com, and it will be done.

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
sprite collection (`play.pokemonshowdown.com/sprites/trainers/`); Showdown asks sites that use its
sprites to link back to it, which this does, here and on the app's Credits screen. Only the names of the chosen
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

The home page's run cards show a mosaic of Pokémon from the run's region, using the same sprites
as above (`src/components/SpriteMosaic.tsx`).

## nuzlocke.app

Milestones (major battles, their order and teams) in `src/data/milestones/`, and the encounter
lists of Inclement Emerald (by BuffelSaft), Run & Bun (by dekzeh), Rising Ruby and Sinking
Sapphire (by Drayano), Radical Red (by soupercell), Unbound (by Skeli), Emerald Kaizo (by
SinisterHoodedFigure), New Generations (by Naglu), Glazed (by Lucbui) and
Blazing Emerald (by Struedelmuffin), and of Scarlet and Violet (which PokéAPI has no encounters for), in `src/data/encounters/`: [nuzlocke.app](https://github.com/domtronn/nuzlocke.app)
by Diego Ballesteros. A few fixes are ours: its Run & Bun list points Winstrate Vito's Victory Road
battle at his first team, it spells Ghetsis "Ghestsis", Emerald Kaizo's Fortree "Foretree" and Scarlet/Violet's West Province "Weat Province", it calls Director Clavell "Clive", New Generations' list misspells a few places and Kangaskhan and
leaves out its first rival battle and Team Rocket's Admins, Glazed's list misspells a few places and
points its Route 39 rival battle at an earlier one, and
`scripts/build-milestones.mjs` and `scripts/build-app-hacks.mjs` correct them. Its licence:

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
event files (plus pokered and pokeyellow, and pokefirered's shared trainer scripts) by
`scripts/build-area-details.mjs`, which also takes the Gen 4 TM and HM list from pokeheartgold. Only the resulting
lists are stored in `src/data/area-details/`. For the ROM hacks, trainers and items by area come
from Drayano's documentation (below).

Diamond/Pearl's roadmap trainers (`scripts/area-details/diamond-pearl.mjs`) combine pokediamond's
trainer data (each trainer's team) with pokeplatinum's map files (where each trainer stands, as
Platinum kept Diamond/Pearl's trainer numbers), checked against Bulbapedia (below).

## Bulbapedia location pages

Brilliant Diamond and Shining Pearl's wild Pokémon (`src/data/encounters/brilliantdiamond.json`
and `shiningpearl.json`: species, levels, chances and how they're found, from the pages' Generation
VIII tables, read by `scripts/build-bdsp.mjs`) and the trainers in each roadmap area of
Diamond/Pearl (items, and the trainers the maps don't show), Brilliant Diamond/Shining Pearl,
Black/White, Black 2/White 2, X/Y, Omega Ruby/Alpha Sapphire, Sun/Moon, Ultra Sun/Ultra Moon and
Sword/Shield
(`src/data/area-details/`) are facts taken from [Bulbapedia](https://bulbapedia.bulbagarden.net)'s
location and Gym pages: which trainers stand where, their Pokémon and levels, and which items
are found there. The pages are read through Bulbapedia's MediaWiki API as text by the scripts in
`scripts/area-details/`, from git-ignored copies in `data-source/bulbapedia/`; none of them are
in this repository. Bulbapedia's text is under the
[Creative Commons Attribution-NonCommercial-ShareAlike 2.5](https://creativecommons.org/licenses/by-nc-sa/2.5/)
licence; no text, images or code from it are included, only these facts.

## Move names on TMs and HMs

The moves taught by each game's TMs and HMs come from PokéAPI's `machines.csv` (above, BSD 3-Clause)
for Diamond/Pearl and Gen 5–7, and from the pret projects (above) or lists written by hand for
Gen 1–4, checked against PokéAPI's.

## Met-location names

The names of the places where save files say a Pokémon was caught (`src/saves/locations.ts`) follow
[Bulbapedia](https://bulbapedia.bulbagarden.net)'s "List of locations by index number" pages.
Bulbapedia's text is under the Creative Commons Attribution-NonCommercial-ShareAlike 2.5 licence;
only the index numbers and the games' own place names are taken, which are facts about the games.

## Inclement Emerald

Inclement Emerald is by BuffelSaft ([source](https://github.com/BuffelSaft/pokeemerald)). Its
trainers and items by area (`src/data/area-details/inclement-emerald.json`) are read from the hack's
own documents, *Inclement Emerald Challenge Mode Trainers Docs* and *Item Locations*, from the
hack's public Google Drive folder. The files aren't in the repository: `scripts/build-area-details.mjs`
reads them from `data-source/hacks/inclement/` when they're there.

Its regular trainers (which the documents don't cover) are placed by the hack's own map files
(`data/maps/*/map.json` and `scripts.inc` in the same source, commit 93e9673, kept in the git-ignored
`data-source/hacks/inclement/repo/`), with the teams from the hack's trainer data (`trainer_parties.h`,
read into `trainers.json` by our Inclement calc and kept in `data-source/hacks/inclement/source-data/`).
Only those facts are used; the files are read as text.

Its wild Pokémon (which ones are in each area, how they're found and their chances) are read from
the hack's source, `src/data/wild_encounters.json`, by `scripts/build-inclement.mjs`. The
repository has no licence, so only those facts are used; the file isn't in this repository.

Its Pokédex (`src/data/dex/inclement-emerald.json`: types, base stats, abilities, moves) and its
level-up learnsets come from the same source (the released "rebalanced" build): our Inclement calc's
`scripts/build-data.mjs` reads them into JSON, which `scripts/build-dex.mjs` reads from
`data-source/hacks/inclement/source-data/` (git-ignored). Its TM/HM, tutor and egg moves are read as
text from three more source files, `src/data/pokemon/tmhm_learnsets.h`, `tutor_learnsets.h` and
`egg_moves.h` (commit 93e9673), kept in `data-source/hacks/inclement/source/` (git-ignored). Move and ability names are PokéAPI's where
the move or ability is an official one; catch rates are PokéAPI's.

## Elite Redux

Elite Redux is by the Elite Redux team, built on Inclement Emerald. Its wild Pokémon, gifts and
legendaries, boss teams for each mode (Normal, Elite, Hell), regular trainers and Pokédex (types,
base stats, abilities, innate abilities, moves, learnsets) are read from the game data that
ForwardFeed's [ER-nextdex](https://github.com/ForwardFeed/ER-nextdex) (the hack's online dex,
GPL-3.0) compiles from the hack's source: `static/js/data/gameDataV2.65-final.json`, downloaded by
`scripts/download-data.mjs` into the git-ignored `data-source/hacks/elite-redux/`. Only those facts
are used; no code is copied and the file isn't in this repository. Its areas and their order are
Inclement Emerald's. Catch rates of official Pokémon are PokéAPI's; the hack's own Pokémon have none.

## Lazarus

Pokémon Lazarus is by Nemo622. Its wild Pokémon (places, methods, levels, chances), gifts and
legendaries, boss teams (Normal mode, with their pools), Pokédex (types, base stats, abilities and
their descriptions, catch rates, learnsets) are read from the author's public
[Lazarus Data](https://docs.google.com/spreadsheets/d/1pMw7DLrgIBFWEvCF1pXOEhAl5ksrGZQbS4wasJr7K-Y)
workbook, exported as .xlsx by `scripts/download-data.mjs` into the git-ignored
`data-source/hacks/lazarus/`. Only those facts are used; the file isn't in this repository. A few
misspelt move names in it ("Mysical Fire", "Seeb Bomb") are matched to the official ones.

## Run & Bun

Run & Bun is by dekzeh. Its boss teams (`src/data/milestones/run-and-bun.json`) come from dekzeh's
own damage calculator, [dekzeh/calc](https://github.com/dekzeh/calc) (MIT licence), whose
`src/js/data/sets/gen8.js` has every trainer's Pokémon with level, nature, ability, item and moves.
Its encounters (`src/data/encounters/run-and-bun.json`) come from dekzeh's official
[Pokémon Locations sheet](https://docs.google.com/spreadsheets/d/1Nxg2u7jMSntjBAyUbKks8BAS0CHjltygKDvrjRpejxU).
Neither file is in this repository: `scripts/run-and-bun-sets.mjs` and `scripts/build-run-and-bun.mjs`
read them from `data-source/hacks/run-and-bun/`. The same calc file gives the regular trainers on
the roadmap (`src/data/area-details/run-and-bun.json`): each is placed where vanilla Emerald's
trainer of the same name stands (from the pret map files, see above). The calc's licence:

```
The MIT License (MIT)

Copyright (c) 2013-2023 Honko and other contributors

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of
the Software, and to permit persons to whom the Software is furnished to do so,
subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS
FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## Radical Red Tracker

Radical Red's mini bosses, optional bosses, Team Rocket and post-game trainers on the roadmap
(`src/data/area-details/radical-red.json`: where each one stands, and its Pokémon's species and
levels) come from the boss data of [Radical Red Tracker](https://radicalredtracker.com/), which
follows Radical Red 4.1's documentation. Only those facts are taken. Its data file isn't in this
repository: `scripts/build-area-details.mjs` reads it as text from
`data-source/hacks/radical-red/bosses.js` when it's there.

## Unbound

Unbound is by Skeli. Its wild Pokémon (`src/data/encounters/unbound.json`) are read from
[ydarissep's Unbound Pokédex](https://github.com/ydarissep/Unbound-Pokedex), whose
`src/locations/encounters.json` is data-mined from the game, by `scripts/build-unbound.mjs`. The
repository has no licence, so only the facts (Pokémon, levels, how they're found) are used; the
file isn't in this repository.

Its boss teams on Difficult, Expert and Insane (`src/data/milestones/unbound.{difficult,expert,insane}.json`)
come from the *Pokémon Unbound 2.1.1.1 Trainers Doc*, the community's spreadsheets of every boss's
Pokémon, levels, abilities, items, moves, natures and EVs, linked from the doc's intro sheet (the
doc doesn't name its authors). `scripts/unbound-bosses.mjs` reads them from
`data-source/hacks/unbound/bosses/`; the files aren't in this repository.

## Drayano's ROM hack documentation

Renegade Platinum, Sacred Gold / Storm Silver, Blaze Black / Volt White and Blaze Black 2 / Volt White 2 Redux encounter data,
Pokémon changes (stats, types, abilities, learnsets) and Renegade Platinum's trainer natures are parsed from Drayano's official documentation, using the copies kept in
[zhenga8533-archive](https://github.com/zhenga8533-archive)'s wiki repositories (Blaze Black / Volt White's from
[bbvw-wiki](https://github.com/zhenga8533-archive/bbvw-wiki), MIT licence, whose `src/files` keep the original text docs;
its regular trainers on the roadmap come from the same docs).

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
they're there. The same pages give the regular trainers shown on the roadmap
(`src/data/area-details/emerald-seaglass.json`: who stands in which section of the walkthrough,
with their Pokémon's species and levels), read by `scripts/build-area-details.mjs`.

## Platinum Kaizo Docs

Everything about Platinum Kaizo (by SinisterHoodedFigure) comes from the community's
[Platinum Kaizo Docs](https://docs.google.com/spreadsheets/d/1y95UYKY9HNgZjUlbeZbQ3BWf5IqcFqAkmstC-OSa6vc)
spreadsheet. Its wild Pokémon with their levels and rates go into
`src/data/encounters/platinum-kaizo.json`. Its Pokémon's stats, types, abilities, moves and
learnsets go into `src/data/dex/` and `src/data/learnsets/`. The big battles go into
`src/data/milestones/platinum-kaizo.json` and every other trainer into
`src/data/area-details/platinum-kaizo.json`, each with full sets. Only those facts are taken.
The spreadsheet's tabs aren't in the repository: the scripts read them as CSV from
`data-source/hacks/platinum-kaizo/` when they're there (see `scripts/platinum-kaizo-docs.mjs`).

## Damage calculators

Each trainer's small "calc" button opens a damage calculator on that fight. NuzDiary only links
to them; it bundles none of their code or data.

- **Official games:** [KinglerChamp's Vanilla Nuzlocke Calc](https://www.kinglercalc.com/)
  ([source](https://github.com/KinglerChamp/VanillaNuzlockeCalc)), a fork of
  [Showdown's damage calc](https://github.com/smogon/damage-calc) with every trainer. When the
  button is clicked, NuzDiary reads the game's trainer list from the calc's site to find the
  trainer's name there, then opens the calc with it and the run's team.
- **Inclement Emerald, Emerald Kaizo, Radical Red and Unbound:** our own
  [Cubed Calcs](https://duesette.github.io/cubed-calcs/). Unbound on Vanilla gets no button: the calc
  has no Vanilla teams.
- ROM hacks with calcs that can't be opened on a trainer (such as hzla's Dynamic Calc) get no button.

## Software

NuzDiary is built with [Tauri](https://tauri.app) (MIT / Apache-2.0), [React](https://react.dev)
(MIT) and [Vite](https://vite.dev) (MIT). Their licences, and those of the other packages it uses,
come with each package in `node_modules/` and in Cargo's registry.

