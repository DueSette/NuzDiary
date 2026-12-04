import type { CSSProperties } from "react";
import type { Game } from "../data/games";

interface BackdropProps {
  game?: Game;
  /** The user's chosen artwork for this game, if any. */
  artUrl: string | null;
}

/**
 * A faded full-window background behind the run screen: the user's artwork for the game,
 * or a soft glow in the game's version color when there is none.
 */
export function Backdrop({ game, artUrl }: BackdropProps) {
  // CSS custom properties can be set per element from React; the stylesheet does the rest.
  const style = {
    "--game-color": game?.color ?? "transparent",
    ...(artUrl ? { backgroundImage: `url("${artUrl}")` } : {}),
  } as CSSProperties;

  return <div className={`backdrop ${artUrl ? "backdrop-art" : "backdrop-glow"}`} style={style} aria-hidden />;
}
