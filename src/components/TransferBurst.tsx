// After a save sync, the Pokémon the run didn't have burst out of the sync bar and fly to where
// they now show on the page (their roadmap stop or encounter row), as if just transferred from the
// save. Ones with nowhere visible to land scatter across the screen and fade.

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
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

const inView = (r: DOMRect) => r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** The sync button's centre, kept on screen when the page has scrolled past it */
const originPoint = (r: DOMRect) => ({
  left: clamp(r.left + r.width / 2, SIZE, innerWidth - SIZE),
  top: clamp(r.top + r.height / 2, SIZE, innerHeight - SIZE),
});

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
    const { left: cx, top: cy } = originPoint(origin);
    const hidden: HTMLElement[] = [];
    const timers: number[] = [];
    const bar = source?.closest(".run-sync") ?? source;
    bar?.classList.add("transfer-source");

    const animations = shown.map((mon, i) => {
      const flyer = flyers.current[i];
      if (!flyer) return undefined;
      // Burst: spread all round, a little further for bigger hauls
      const angle = (i / shown.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
      const reach = 110 + Math.random() * 90 + Math.min(shown.length, 12) * 6;
      const bx = clamp(cx + Math.cos(angle) * reach, SIZE, innerWidth - SIZE) - cx;
      const by = clamp(cy + Math.sin(angle) * reach, SIZE, innerHeight - SIZE) - cy;
      // Land on the Pokémon's sprite on the page, or fly off somewhere on screen and fade
      const target = [...document.querySelectorAll<HTMLElement>(`[data-transfer-target="${CSS.escape(mon.id)}"]`)].find(
        (el) => inView(el.getBoundingClientRect()),
      );
      const rect = target?.getBoundingClientRect();
      const tx = (rect ? rect.left + rect.width / 2 : cx + bx * 2.2 + (Math.random() - 0.5) * 200) - cx;
      const ty = (rect ? rect.top + rect.height / 2 : cy + by * 2.2 + Math.random() * 160) - cy;
      const scale = rect ? Math.max(rect.width, rect.height) / SIZE : 0.6;
      const spin = (Math.random() - 0.5) * 50;
      if (target) {
        target.style.visibility = "hidden";
        hidden.push(target);
      }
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
            opacity: rect ? 1 : 0,
          },
        ],
        { duration: DURATION_MS, delay: i * stagger, fill: "both" },
      );
      animation.onfinish = () => {
        flyer.style.display = "none";
        if (!target) return;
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
      hidden.forEach((el) => {
        el.style.visibility = "";
        el.classList.remove("transfer-landed");
      });
      bar?.classList.remove("transfer-source");
    };
    // Plays once, for the Pokémon it was mounted with
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
