import type { Game } from "../data/games";

interface GameBadgeProps {
  game: Game;
}

/** A small colored tile standing in for box art: the game's version color, name and generation. */
export function GameBadge({ game }: GameBadgeProps) {
  return (
    <div
      className="game-badge"
      style={{ backgroundColor: game.color, color: game.textColor }}
      title={`Pokémon ${game.name} · ${game.region} · ${game.platform}`}
    >
      <span className="game-badge-name">{game.name}</span>
      <span className="game-badge-gen">Gen {game.generation}</span>
    </div>
  );
}
