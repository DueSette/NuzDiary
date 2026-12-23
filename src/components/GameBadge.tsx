import { useState } from "react";
import { useMascotArt } from "../artwork";
import { useBoxArt } from "../boxart";
import type { Game } from "../data/games";
import type { RomHack } from "../data/hacks";

interface GameBadgeProps {
  game: Game;
  /** For a ROM hack's run: the hack's own cover, made from its mascot, with a "Hack" ribbon */
  hack?: RomHack;
  /** For a randomized run: a die peeks out from behind the badge */
  randomized?: boolean;
}

/**
 * The game's box art, on a tile in its version color. Until the cover has loaded (or when it
 * can't be, e.g. offline), the tile shows the game's name and generation instead. ROM hacks
 * have no box art, so theirs is made up: the hack's mascot on its color, with its name.
 */
export function GameBadge({ game, hack, randomized }: GameBadgeProps) {
  const cover = hack ? <HackCover game={game} hack={hack} /> : <GameCover game={game} />;
  if (!randomized) return cover;
  return (
    <div className="game-badge-randomized">
      <Die />
      {cover}
    </div>
  );
}

/** A die showing five, drawn to sit mostly hidden behind the badge's bottom right corner. */
function Die() {
  return (
    <svg className="game-badge-die" viewBox="0 0 40 40" role="img" aria-label="Randomized">
      <title>Randomized</title>
      <rect x="1" y="1" width="38" height="38" rx="8" fill="#fdfdfd" stroke="#2b2b33" strokeWidth="2" />
      {[[11, 11], [29, 11], [20, 20], [11, 29], [29, 29]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="4" fill="#d6303f" />
      ))}
    </svg>
  );
}

function GameCover({ game }: { game: Game }) {
  const cover = useBoxArt(game.id);
  const [failed, setFailed] = useState<string | null>(null);
  const showCover = cover && failed !== cover;

  return (
    <div
      className={`game-badge ${showCover ? "game-badge-cover" : ""}`}
      style={{ backgroundColor: game.color, color: game.textColor }}
      title={`Pokémon ${game.name} · ${game.region} · ${game.platform}`}
    >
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

/** The name's size on a hack's cover: smaller when its longest word wouldn't fit the tile. */
function coverNameSize(name: string): string {
  const longest = Math.max(...name.split(" ").map((word) => word.length));
  return `${Math.min(0.78, 6.4 / longest).toFixed(2)}rem`;
}

function HackCover({ game, hack }: { game: Game; hack: RomHack }) {
  const mascot = useMascotArt(game.id, hack);
  const [failed, setFailed] = useState<string | null>(null);
  const showMascot = mascot && failed !== mascot;

  return (
    <div
      className="game-badge game-badge-made"
      style={{ backgroundColor: hack.color, color: "#ffffff" }}
      title={`${hack.name} · a ROM hack of Pokémon ${hack.basedOn ?? game.name}`}
    >
      <span className="game-badge-hack">Hack</span>
      {showMascot && (
        <img src={mascot} alt="" className="game-badge-mascot" draggable={false} onError={() => setFailed(mascot)} />
      )}
      <span className="game-badge-name" style={{ fontSize: coverNameSize(hack.name) }}>{hack.name}</span>
      {!showMascot && <span className="game-badge-gen">Gen {hack.generation}</span>}
    </div>
  );
}
