// Games where the player character you pick changes who you battle. In Ruby, Sapphire and
// Emerald your rival is May if you play as Brendan and Brendan if you play as May; in X and Y
// it's Serena or Calem. Their teams are the same. In the Hoenn games the game works out
// natures and genders from the rival's name, so the milestone data keeps a build for each
// (keys like "brendan/grass", see scripts/build-milestones.mjs).

export interface PlayerCharacter {
  id: string;
  name: string;
}

const HOENN: PlayerCharacter[] = [
  { id: "brendan", name: "Brendan" },
  { id: "may", name: "May" },
];

const KALOS: PlayerCharacter[] = [
  { id: "calem", name: "Calem" },
  { id: "serena", name: "Serena" },
];

const CHARACTERS: Record<string, PlayerCharacter[]> = {
  ruby: HOENN,
  sapphire: HOENN,
  emerald: HOENN,
  omegaruby: HOENN,
  alphasapphire: HOENN,
  x: KALOS,
  y: KALOS,
};

/** The characters you can play as in a game, or [] when it makes no difference to the data. */
export function charactersFor(gameId: string): PlayerCharacter[] {
  return CHARACTERS[gameId] ?? [];
}
