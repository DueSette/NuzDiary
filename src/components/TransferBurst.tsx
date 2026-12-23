// After a save sync, the Pokémon the run didn't have burst out of the sync bar and fly to where
// they now show on the page, as if just transferred from the save: their roadmap stop, or the
// stretch of the roadmap it's folded in. Ones without a place there (hatched or traded, say) go
// into the Team button. The page scrolls first when those places aren't on screen.

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { scrollToShow } from "../transferScroll";
import { Sprite } from "./Sprite";

export interface Transfer {
  /** The new encounter's id, to find where it shows ([data-transfer-target]) */
  id: string;
  species: string;
}

/** More than this and the rest arrive without a flight */
const MAX_FLYERS = 100;
const SIZE = 48;
const DURATION_MS = 1300;
/** The gap between take-offs, shrunk for big hauls so the whole burst stays under about 2 seconds of launches */
const STAGGER_MS = 60;
const MAX_LAUNCH_SPREAD_MS = 1800;

/** Room kept free when scrolling: the roadmap's search bar at the top, the run's bottom bar */
const MARGIN_TOP = 80;
const MARGIN_BOTTOM = 100;

/** Where a Pokémon lands: its own sprite, or something it's put away in (a folded stretch, the Team button) */
interface Landing {
  el: HTMLElement;
  into: boolean;
}

function findLanding(id: string): Landing | undefined {
  const own = document.querySelector<HTMLElement>(`.roadmap [data-transfer-target="${CSS.escape(id)}"]`);
  if (own) return { el: own, into: false };
  const el =
    document.querySelector<HTMLElement>(`[data-transfer-leg~="${CSS.escape(id)}"]`) ??
    document.querySelector<HTMLElement>("[data-transfer-fallback]");
  return el ? { el, into: true } : undefined;
}

/** Scrolls the landing spots into view, and resolves once the page has stopped moving. */
async function showLandings(landings: (Landing | undefined)[]) {
  const spots = landings.flatMap((l) => (l && !l.el.matches("[data-transfer-fallback]") ? [l.el.getBoundingClientRect()] : []));
  if (!spots.length) return;
  const by = scrollToShow(spots, { top: MARGIN_TOP, bottom: innerHeight - MARGIN_BOTTOM });
  if (!by) return;
  window.scrollBy({ top: by, behavior: "smooth" });
  const start = Date.now();
  let last = NaN;
  let still = 0;
  while (still < 3 && Date.now() - start < 1200) {
    await new Promise((resolve) => setTimeout(resolve, 40));
    still = scrollY === last ? still + 1 : 0;
    last = scrollY;
  }
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** The sync button's centre, kept on screen when the page has scrolled past it */
const originPoint = (r: DOMRect) => ({
  left: clamp(r.left + r.width / 2, SIZE, innerWidth - SIZE),
  top: clamp(r.top + r.height / 2, SIZE, innerHeight - SIZE),
});

/** A pulse on what a Pokémon just went into; for a folded stretch, all of it lights up too */
function receive(el: HTMLElement) {
  el.animate([{ transform: "scale(1.5)", filter: "brightness(1.8)" }, { transform: "none", filter: "none" }], { duration: 450, easing: "ease-out" });
  el.closest(".roadmap-leg")?.animate(
    [{ boxShadow: "0 0 0 2px var(--accent)" }, { boxShadow: "0 0 0 2px transparent" }],
    { duration: 900, easing: "ease-out" },
  );
}

interface TransferBurstProps {
  mons: Transfer[];
  onDone: () => void;
}

export function TransferBurst({ mons, onDone }: TransferBurstProps) {
  const flyers = useRef<(HTMLSpanElement | null)[]>([]);
  const ring = useRef<HTMLSpanElement | null>(null);
  const shown = mons.slice(0, MAX_FLYERS);
  const stagger = Math.min(STAGGER_MS, MAX_LAUNCH_SPREAD_MS / shown.length);
  // The sync button in the run's bottom bar (RunDock.tsx), else the one in the sync strip
  const source = document.querySelector<HTMLElement>(".run-dock-sync") ?? document.querySelector<HTMLElement>(".run-sync-button");
  const origin = source?.getBoundingClientRect();

  useEffect(() => {
    if (!origin || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onDone();
      return;
    }
    const landings = shown.map((mon) => findLanding(mon.id));
    // Their own sprites stay hidden until the flyers land on them
    const own = landings.flatMap((l) => (l && !l.into ? [l.el] : []));
    own.forEach((el) => (el.style.visibility = "hidden"));
    let stop: (() => void) | undefined;
    let cancelled = false;
    showLandings(landings).then(() => {
      if (!cancelled) stop = launch(landings);
    });
    return () => {
      cancelled = true;
      stop?.();
      own.forEach((el) => {
        el.style.visibility = "";
        el.classList.remove("transfer-landed");
      });
    };
    // Plays once, for the Pokémon it was mounted with
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Starts the flights; returns how to call them off */
  function launch(landings: (Landing | undefined)[]) {
    const { left: cx, top: cy } = originPoint(source!.getBoundingClientRect());
    const timers: number[] = [];
    const bar = source?.closest(".run-sync") ?? source;
    bar?.classList.add("transfer-source");

    const animations = shown.map((_, i) => {
      const flyer = flyers.current[i];
      if (!flyer) return undefined;
      // Burst: spread all round, a little further for bigger hauls
      const angle = (i / shown.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
      const reach = 110 + Math.random() * 90 + Math.min(shown.length, 12) * 6;
      const bx = clamp(cx + Math.cos(angle) * reach, SIZE, innerWidth - SIZE) - cx;
      const by = clamp(cy + Math.sin(angle) * reach, SIZE, innerHeight - SIZE) - cy;
      const landing = landings[i];
      const rect = landing?.el.getBoundingClientRect();
      // Its own sprite, or undefined when it goes into something
      const target = landing && !landing.into ? landing.el : undefined;
      // With too many places to show at once, the rest fly to the screen's edge on their way there
      const tx = clamp(rect ? rect.left + rect.width / 2 : cx + bx, SIZE / 2, innerWidth - SIZE / 2) - cx;
      const ty = clamp(rect ? rect.top + rect.height / 2 : cy + by, SIZE / 2, innerHeight - SIZE / 2) - cy;
      const scale = target && rect ? Math.max(rect.width, rect.height) / SIZE : 0.4;
      const spin = (Math.random() - 0.5) * 50;
      const animation = flyer.animate(
        [
          { transform: "translate(-50%, -50%) scale(0.2)", opacity: 0, easing: "cubic-bezier(0.15, 0.9, 0.3, 1)" },
          { opacity: 1, offset: 0.08 },
          {
            transform: `translate(calc(-50% + ${bx}px), calc(-50% + ${by}px)) scale(1.35) rotate(${spin}deg)`,
            opacity: 1,
            offset: 0.4,
            easing: "cubic-bezier(0.55, 0, 0.8, 0.4)",
          },
          {
            transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) scale(${scale}) rotate(0deg)`,
            opacity: target ? 1 : 0.2,
          },
        ],
        { duration: DURATION_MS, delay: i * stagger, fill: "both" },
      );
      animation.onfinish = () => {
        flyer.style.display = "none";
        if (!target) {
          if (landing) receive(landing.el);
          return;
        }
        target.style.visibility = "";
        target.classList.add("transfer-landed");
        timers.push(window.setTimeout(() => target.classList.remove("transfer-landed"), 900));
      };
      return animation;
    });
    ring.current?.animate(
      [
        { transform: "translate(-50%, -50%) scale(0.3)", opacity: 0.9 },
        { transform: "translate(-50%, -50%) scale(5)", opacity: 0 },
      ],
      { duration: 700, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)", fill: "both" },
    );
    timers.push(window.setTimeout(() => bar?.classList.remove("transfer-source"), 900));
    // Done once every flight has landed and its bounce played; cancelled ones (unmounting) reject
    Promise.all(animations.map((a) => a?.finished)).then(
      () => timers.push(window.setTimeout(onDone, 950)),
      () => {},
    );

    return () => {
      animations.forEach((a) => a?.cancel());
      timers.forEach(clearTimeout);
      bar?.classList.remove("transfer-source");
    };
  }

  if (!origin) return null;
  const at = originPoint(origin);
  return createPortal(
    <div className="transfer-burst" aria-hidden>
      <span ref={ring} className="transfer-ring" style={at} />
      {shown.map((mon, i) => (
        <span key={mon.id} ref={(el) => void (flyers.current[i] = el)} className="transfer-flyer" style={at}>
          <Sprite species={mon.species} size={SIZE} />
        </span>
      ))}
    </div>,
    document.body,
  );
}
