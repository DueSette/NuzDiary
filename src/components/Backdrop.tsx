import type { CSSProperties } from "react";
import { useBoxArt } from "../boxart";
import type { Game } from "../data/games";

interface BackdropProps {
  game?: Game;
  /** The user's chosen artwork for this game, if any. */
  artUrl: string | null;
}

/**
 * A faded full-window background behind the run screen: the user's artwork for the game,
 * else the game's box art, else a soft glow in the game's version color.
 */
export function Backdrop({ game, artUrl }: BackdropProps) {
  const cover = useBoxArt(artUrl ? undefined : game?.id);
  const image = artUrl ?? cover;
  // CSS custom properties can be set per element from React; the stylesheet does the rest.
  const style = {
    "--game-color": game?.color ?? "transparent",
    ...(image ? { backgroundImage: `url("${image}")` } : {}),
  } as CSSProperties;

  const kind = artUrl ? "backdrop-art" : cover ? "backdrop-art backdrop-cover" : "backdrop-glow";
  return <div className={`backdrop ${kind}`} style={style} aria-hidden />;
}
