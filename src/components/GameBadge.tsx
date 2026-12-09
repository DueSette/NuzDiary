import { useState } from "react";
import { useMascotArt } from "../artwork";
import { useBoxArt } from "../boxart";
import type { Game } from "../data/games";
import type { RomHack } from "../data/hacks";

interface GameBadgeProps {
  game: Game;
  /** For a ROM hack's run: the hack's own cover, made from its mascot, with a "Hack" ribbon */
  hack?: RomHack;
}

/**
 * The game's box art, on a tile in its version color. Until the cover has loaded (or when it
 * can't be, e.g. offline), the tile shows the game's name and generation instead. ROM hacks
 * have no box art, so theirs is made up: the hack's mascot on its color, with its name.
 */
export function GameBadge({ game, hack }: GameBadgeProps) {
  return hack ? <HackCover game={game} hack={hack} /> : <GameCover game={game} />;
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
      <span className="game-badge-name">{hack.name}</span>
      {!showMascot && <span className="game-badge-gen">Gen {hack.generation}</span>}
    </div>
  );
}
