import { useState } from "react";

// Trainer sprites from Pokémon Showdown, in each game's own style. Which file goes with which
// milestone is worked out when the data is built (scripts/trainer-sprites.mjs). Showdown's
// server doesn't allow cross-origin downloads, so unlike other artwork these can't be saved to
// the data folder: the <img> loads them directly and the webview's HTTP cache keeps them.
const spriteUrl = (name: string) => `https://play.pokemonshowdown.com/sprites/trainers/${name}.png`;

interface TrainerSpriteProps {
  /** Showdown sprite names, e.g. ["roxanne-gen3"]; two for a double battle. */
  sprites?: string[];
  name: string;
  size?: number;
}

/** A trainer's picture (or two, side by side), or their initial when there's none. */
export function TrainerSprite({ sprites = [], name, size = 40 }: TrainerSpriteProps) {
  const [failed, setFailed] = useState<string[]>([]);
  const shown = sprites.filter((s) => !failed.includes(s));
  return (
    <span className="trainer-sprite" style={{ height: size, minWidth: size }} aria-hidden>
      {shown.length > 0 ? (
        shown.map((sprite) => (
          <img
            key={sprite}
            src={spriteUrl(sprite)}
            height={size}
            width={size}
            alt=""
            draggable={false}
            onError={() => setFailed((f) => [...f, sprite])}
          />
        ))
      ) : (
        <span className="trainer-sprite-initial" style={{ width: size, fontSize: size * 0.45 }}>
          {name.trim().charAt(0)}
        </span>
      )}
    </span>
  );
}
