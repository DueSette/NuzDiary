// Where to scroll before a sync's new Pokémon fly to their places (TransferBurst.tsx).

/** A landing spot's top and bottom, in pixels from the top of the window */
export interface Span {
  top: number;
  bottom: number;
}

/**
 * How far to scroll (down when positive) so the landing spots show between `top` and `bottom`:
 * not at all when they already do, centred when they fit, else to where the most of them show.
 */
export function scrollToShow(spots: Span[], { top, bottom }: Span): number {
  if (spots.every((s) => s.top >= top && s.bottom <= bottom)) return 0;
  const first = Math.min(...spots.map((s) => s.top));
  const last = Math.max(...spots.map((s) => s.bottom));
  const height = bottom - top;
  if (last - first <= height) return (first + last) / 2 - (top + bottom) / 2;
  const shownFrom = (from: number) => spots.filter((s) => s.top >= from && s.bottom <= from + height).length;
  const starts = spots.map((s) => s.top).sort((a, b) => a - b);
  const best = starts.reduce((a, b) => (shownFrom(b) > shownFrom(a) ? b : a));
  return best - top;
}
