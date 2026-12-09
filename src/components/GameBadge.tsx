import { useState } from "react";
import { useBoxArt } from "../boxart";
import type { Game } from "../data/games";
import type { RomHack } from "../data/hacks";

interface GameBadgeProps {
  game: Game;
  /** For a ROM hack's run: its base game's cover with a "Hack" ribbon */
  hack?: RomHack;
}

/**
 * The game's box art, on a tile in its version color. Until the cover has loaded (or when it
 * can't be, e.g. offline), the tile shows the game's name and generation instead.
 */
export function GameBadge({ game, hack }: GameBadgeProps) {
  const cover = useBoxArt(game.id);
  const [failed, setFailed] = useState<string | null>(null);
  const showCover = cover && failed !== cover;

  return (
    <div
      className={`game-badge ${showCover ? "game-badge-cover" : ""}`}
      style={{ backgroundColor: game.color, color: game.textColor }}
      title={hack ? `${hack.name} · a ROM hack of Pokémon ${hack.basedOn ?? game.name}` : `Pokémon ${game.name} · ${game.region} · ${game.platform}`}
    >
      {hack && <span className="game-badge-hack">Hack</span>}
      {showCover ? (
        <img src={cover} alt={`Pokémon ${game.name} box art`} draggable={false} onError={() => setFailed(cover)} />
      ) : (
        <>
          <span className="game-badge-name">{game.name}</span>
          <span className="game-badge-gen">Gen {game.generation}</span>
        </>
      )}
    </div>
  );
}
