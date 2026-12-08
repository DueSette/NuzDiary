import type { CSSProperties } from "react";
import { useMascotArt } from "../artwork";
import type { Game } from "../data/games";

interface BackdropProps {
  game?: Game;
  /** The user's chosen artwork for this game, if any. */
  artUrl: string | null;
}

/**
 * A faded full-window background behind the run screen: the user's artwork for the game if
 * they picked one, else a soft glow in the game's version color with the game's mascot
 * (official artwork, no logos) faded into the top right.
 */
export function Backdrop({ game, artUrl }: BackdropProps) {
  const mascot = useMascotArt(artUrl ? undefined : game?.id);
  // CSS custom properties can be set per element from React; the stylesheet does the rest.
  const style = { "--game-color": game?.color ?? "transparent" } as CSSProperties;

  if (artUrl) {
    return <div className="backdrop backdrop-art" style={{ ...style, backgroundImage: `url("${artUrl}")` }} aria-hidden />;
  }
  return (
    <>
      <div className="backdrop backdrop-glow" style={style} aria-hidden />
      {mascot && <div className="backdrop backdrop-mascot" style={{ backgroundImage: `url("${mascot}")` }} aria-hidden />}
    </>
  );
}
