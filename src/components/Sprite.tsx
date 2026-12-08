import { useEffect, useState, type CSSProperties } from "react";
import { TYPE_COLORS, typesOf } from "../data/pokemonTypes";
import { dexNumber, spriteUrl } from "../sprites";

interface SpriteProps {
  species: string;
  /** Size in pixels (square) */
  size?: number;
  className?: string;
}

/**
 * A Pokémon's sprite. Until it has loaded, or when there's none (offline, unknown name), it
 * shows a circle in the species' type colours with its first letters instead.
 */
export function Sprite({ species, size = 40, className = "" }: SpriteProps) {
  const dex = dexNumber(species);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    setFailed(false);
    if (dex) spriteUrl(dex).then((u) => !cancelled && setUrl(u));
    return () => {
      cancelled = true;
    };
  }, [dex]);

  if (url && !failed) {
    return (
      <img
        className={`sprite ${className}`}
        src={url}
        width={size}
        height={size}
        alt=""
        draggable={false}
        onError={() => setFailed(true)}
      />
    );
  }

  const [primary, secondary] = typesOf(species);
  const style = {
    width: size,
    height: size,
    fontSize: size * 0.32,
    "--type-1": TYPE_COLORS[primary] ?? "#888",
    "--type-2": TYPE_COLORS[secondary ?? primary] ?? "#888",
  } as CSSProperties;
  return (
    <span className={`sprite sprite-placeholder ${className}`} style={style} aria-hidden>
      {species.trim().slice(0, 2)}
    </span>
  );
}
