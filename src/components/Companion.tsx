import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { evolutionsOf } from "../data/evolutions";
import { speciesUpTo } from "../data/encounterData";
import { TYPE_COLORS, typesOf } from "../data/pokemonTypes";
import { pokemonStatus, type Death, type Encounter, type RunStatus } from "../types";
import { DeathForm } from "./DeathForm";
import { EvolvePicker } from "./EvolvePicker";
import { ItemIcon } from "./ItemIcon";
import { useAnyModalOpen } from "./Modal";
import { Sprite } from "./Sprite";

interface CompanionProps {
  /** The current companion, if anything's been caught */
  companion?: Encounter;
  /** Every caught Pokémon, to pick a new companion from */
  caught: Encounter[];
  /** The game's generation, so Evolve only offers species that exist there */
  generation?: number;
  /** Evolutions are randomized: Evolve takes any species */
  evolvesToAny?: boolean;
  status: RunStatus;
  /** Counts it reacts to when they change */
  progress: { caught: number; defeated: number; dead: number };
  onChoose: (pokemonId: string) => void;
  onEvolve: (pokemonId: string, species: string) => void;
  onDie: (pokemonId: string, death: Death) => void;
  onRevive: (pokemonId: string) => void;
}

/** A one-off animation, named after its CSS class (.companion-react-<name>). */
type Reaction = "hop" | "spin" | "wiggle" | "cheer" | "sad" | "evolving" | "roll" | "backflip" | "boing" | null;
/** What it does when poked away from its slot, like a fidget toy (see fidget below) */
const TRICKS = ["spin", "roll", "backflip", "boing", "hop"] as const;
type ParticleKind = "sparkle" | "heart" | "star" | "sweat";
interface Burst {
  id: number;
  kind: ParticleKind;
  count: number;
  colors: string[];
}

const PARTICLE_GLYPHS: Record<ParticleKind, string[]> = {
  sparkle: ["✦", "✧", "•", "✦"],
  heart: ["♥"],
  star: ["★", "☆", "✦"],
  sweat: ["💧"],
};

/**
 * Where the companion is shown: over its slot in the stats bar, in the bottom-right corner
 * once the slot has scrolled away, or perched on the top-right corner of an open popup,
 * peeking over its edge.
 */
type Place = "slot" | "corner" | "peek";
/** Size of the companion's stage, in pixels; matches .companion-stage in App.css */
const STAGE = { width: 140, height: 104 };
/** How much of the stage sinks behind a popup's top edge when peeking over it */
const PEEK_HIDDEN = 46;

/**
 * Where it waits once its slot has scrolled away: beside the run's bottom bar (RunDock), or
 * the bottom-right corner when there's no bar or no room next to it.
 */
function cornerSpot(width: number, height: number) {
  const dock = document.querySelector(".run-dock")?.getBoundingClientRect();
  if (dock && dock.right + 8 + STAGE.width <= width) return { x: dock.right + 8, y: dock.bottom - STAGE.height + 6 };
  return { x: width - STAGE.width - 12, y: height - STAGE.height - 8 };
}

const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const typeColors = (species: string) => typesOf(species).map((t) => TYPE_COLORS[t] ?? "#fff");

/**
 * The run's companion: one caught Pokémon that lives on the overview and reacts to how the
 * run is going. It bobs while idle, now and then hops, spins or follows the mouse, cheers
 * at catches and wins, droops when a teammate dies, and plays the evolution animation when
 * it evolves. Clicking it in its slot opens a picker to change it, evolve it or record its
 * death; anywhere else, it does a trick.
 */
export function Companion(props: CompanionProps) {
  const { companion, caught, generation, evolvesToAny, status, progress, onChoose, onEvolve, onDie, onRevive } = props;
  const [reaction, setReaction] = useState<Reaction>(null);
  const [bursts, setBursts] = useState<Burst[]>([]);
  // While evolving: the species it was, shown flickering with the new one.
  const [evolvingFrom, setEvolvingFrom] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const floatRef = useRef<HTMLDivElement>(null);
  const followRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const following = useRef(false);

  // ----- Where it is -----
  const modalOpen = useAnyModalOpen();
  const [slotVisible, setSlotVisible] = useState(true);
  const place: Place = modalOpen ? "peek" : slotVisible ? "slot" : "corner";
  // The animation loops below read this ref, so they don't restart when the place changes.
  const placeRef = useRef(place);
  placeRef.current = place;

  // Popups on this page leave room above them for it to perch on (see .modal-overlay).
  useEffect(() => {
    document.body.classList.add("has-companion");
    return () => document.body.classList.remove("has-companion");
  }, []);

  // An IntersectionObserver tells us when the slot scrolls (mostly) out of view.
  useEffect(() => {
    const slot = slotRef.current;
    if (!slot) return;
    const observer = new IntersectionObserver(([entry]) => setSlotVisible(entry.intersectionRatio >= 0.6), {
      threshold: [0, 0.6, 1],
    });
    observer.observe(slot);
    return () => observer.disconnect();
  }, []);

  // Moves the floating companion to its place every frame: glides there after the place
  // changes, then sticks to it exactly (so it scrolls along with its slot without lagging).
  useEffect(() => {
    const pos = { x: NaN, y: NaN };
    let settled = false;
    let lastPlace = placeRef.current;
    let frame = requestAnimationFrame(function tick() {
      const slot = slotRef.current?.getBoundingClientRect();
      const float = floatRef.current;
      if (slot && float) {
        const place = placeRef.current;
        if (place !== lastPlace) [settled, lastPlace] = [false, place];
        // clientWidth leaves out the scrollbar, unlike window.innerWidth.
        const width = document.documentElement.clientWidth;
        const height = window.innerHeight;
        // The popup on top, when peeking: the last one opened is last in the page.
        const sheets = place === "peek" ? document.querySelectorAll(".modal-sheet") : [];
        const sheet = sheets.length ? sheets[sheets.length - 1].getBoundingClientRect() : null;
        const target =
          place === "slot"
            ? { x: slot.left, y: slot.top }
            : place === "corner" || !sheet
              ? cornerSpot(width, height)
              : // Perched on the popup's top-right corner, its lower part behind the edge
                { x: sheet.right - STAGE.width - 20, y: sheet.top - STAGE.height + PEEK_HIDDEN };
        if (Number.isNaN(pos.x) || settled || prefersReducedMotion()) Object.assign(pos, target);
        else {
          pos.x += (target.x - pos.x) * 0.14;
          pos.y += (target.y - pos.y) * 0.14;
          if (Math.abs(target.x - pos.x) + Math.abs(target.y - pos.y) < 1) settled = true;
        }
        float.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
        // Whatever's below the popup's top edge is cut off, so it looks tucked in behind it.
        // (It's drawn above popups, so this is how it gets "behind" one.) The polygon reaches
        // well past the stage on the other sides, so particles can still fly out.
        const behind = sheet ? Math.max(0, pos.y + STAGE.height - sheet.top) : 0;
        float.style.clipPath = behind > 0 ? `polygon(-300px -300px, 440px -300px, 440px ${STAGE.height - behind}px, -300px ${STAGE.height - behind}px)` : "";
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const isDead = companion ? pokemonStatus(companion) === "dead" : false;
  // Whether it acts on its own: not when fainted, or when the run is over and lost.
  const lively = companion && !isDead && status !== "failed" && status !== "abandoned";

  // Clear the class first and set it on the next frame, so the same animation can replay.
  // (Re-keying the element would remount the sprite, which flashes while it reloads.)
  const react = (name: Reaction) => {
    setReaction(null);
    requestAnimationFrame(() => setReaction(name));
  };
  const burst = (kind: ParticleKind, count: number, colors: string[]) => {
    const id = Date.now() + Math.random();
    setBursts((list) => [...list, { id, kind, count, colors }]);
    window.setTimeout(() => setBursts((list) => list.filter((b) => b.id !== id)), 1800);
  };

  // Poked away from its slot: a random trick (never the same twice running), and now and
  // then a little puff of particles, like a fidget toy.
  const lastTrick = useRef<Reaction>(null);
  const fidget = () => {
    if (!lively || evolvingFrom || prefersReducedMotion()) return;
    const choices = TRICKS.filter((t) => t !== lastTrick.current);
    const trick = choices[Math.floor(Math.random() * choices.length)];
    lastTrick.current = trick;
    react(trick);
    if (Math.random() < 0.5) {
      const kinds: ParticleKind[] = ["sparkle", "star", "heart"];
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      const colors = kind === "heart" ? ["#f472b6", "#fb7185"] : [...typeColors(companion!.species), "#ffffff"];
      burst(kind, 5 + Math.floor(Math.random() * 6), colors);
    }
  };

  // ----- Reacting to progress -----
  const previous = useRef({ ...progress, id: companion?.id, species: companion?.species, status });
  useEffect(() => {
    const before = previous.current;
    previous.current = { ...progress, id: companion?.id, species: companion?.species, status };
    if (!companion) return;
    if (before.id === companion.id && before.species && before.species !== companion.species) {
      // It evolved: flicker between old and new, then burst into the new form.
      setEvolvingFrom(before.species);
      react("evolving");
      return;
    }
    if (before.id !== companion.id) {
      react("hop");
      burst("sparkle", 10, typeColors(companion.species));
    } else if (status === "won" && before.status !== "won") {
      react("spin");
      burst("star", 24, ["#facc15", "#fde68a", "#fff"]);
    } else if (progress.defeated > before.defeated) {
      react("spin");
      burst("star", 16, ["#facc15", "#fde68a"]);
    } else if (progress.caught > before.caught) {
      react("cheer");
      burst("heart", 8, ["#f472b6", "#fb7185"]);
    } else if (progress.dead > before.dead && !isDead) {
      react("sad");
      burst("sweat", 2, ["#93c5fd"]);
    }
  }, [companion, progress.caught, progress.defeated, progress.dead, status, isDead]);

  // The evolution: ~2.4 s of flickering, then the burst.
  useEffect(() => {
    if (!evolvingFrom || !companion) return;
    const done = window.setTimeout(() => {
      setEvolvingFrom(null);
      react("hop");
      burst("sparkle", 36, [...typeColors(companion.species), "#ffffff"]);
      burst("star", 12, ["#fde68a", "#ffffff"]);
    }, 2400);
    return () => window.clearTimeout(done);
    // Not the whole `companion`: it's a new object after every change to the run.
  }, [evolvingFrom, companion?.species]);

  // ----- Idle life: something every 6–12 seconds -----
  useEffect(() => {
    if (!lively || prefersReducedMotion()) return;
    let timer: number;
    const schedule = () => {
      timer = window.setTimeout(() => {
        const roll = Math.random();
        if (status === "won" && roll < 0.4) {
          react("spin");
          burst("star", 10, ["#facc15", "#fff"]);
        } else if (roll < 0.3) react("hop");
        else if (roll < 0.5) react("wiggle");
        else if (roll < 0.65) react("spin");
        else {
          // Curious: follow the mouse around for a few seconds.
          following.current = true;
          window.setTimeout(() => (following.current = false), 5000);
        }
        schedule();
      }, 6000 + Math.random() * 6000);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [lively, status]);

  // ----- Looking at (and sometimes following) the mouse -----
  useEffect(() => {
    if (!lively || prefersReducedMotion()) return;
    const mouse = { x: 0, y: 0, seen: false };
    const current = { x: 0, y: 0 };
    const onMove = (event: MouseEvent) => Object.assign(mouse, { x: event.clientX, y: event.clientY, seen: true });
    window.addEventListener("mousemove", onMove);
    let frame = requestAnimationFrame(function tick() {
      const stage = stageRef.current?.getBoundingClientRect();
      if (stage && mouse.seen) {
        const cx = stage.left + stage.width / 2;
        const cy = stage.top + stage.height / 2;
        // In the slot it can wander either way; in the corner only inwards; peeking, it stays put.
        const reach = { slot: [-46, 46], corner: [-60, 0], peek: [0, 0] }[placeRef.current];
        const target = following.current
          ? {
              x: Math.max(reach[0], Math.min(reach[1], (mouse.x - cx) * 0.25)),
              y: Math.max(-14, Math.min(placeRef.current === "slot" ? 10 : 0, (mouse.y - cy) * 0.1)),
            }
          : { x: 0, y: 0 };
        // Ease towards the target, so it glides instead of snapping.
        current.x += (target.x - current.x) * 0.08;
        current.y += (target.y - current.y) * 0.08;
        if (followRef.current) followRef.current.style.transform = `translate(${current.x}px, ${current.y}px)`;
        // Sprites face left; turn it round when the mouse is on its right.
        if (faceRef.current) faceRef.current.classList.toggle("facing-right", mouse.x > cx + 24);
      }
      frame = requestAnimationFrame(tick);
    });
    return () => {
      window.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(frame);
      if (followRef.current) followRef.current.style.transform = "";
    };
  }, [lively]);

  const name = companion ? (companion.nickname ?? companion.species) : null;
  const mood = isDead ? "fainted" : status === "failed" || status === "abandoned" ? "sleepy" : status === "won" ? "proud" : "";

  const picker = pickerOpen && place === "slot" && (
    <CompanionPicker
      companion={companion}
      caught={caught}
      generation={generation}
      evolvesToAny={evolvesToAny}
      onClose={() => setPickerOpen(false)}
      onChoose={(id) => {
        onChoose(id);
        setPickerOpen(false);
      }}
      onEvolve={(id, species) => {
        onEvolve(id, species);
        setPickerOpen(false);
      }}
      onDie={(id, death) => {
        onDie(id, death);
        setPickerOpen(false);
      }}
      onRevive={onRevive}
    />
  );

  // The companion itself lives in a layer fixed over the whole window, above popups, and
  // moves between places. createPortal renders it into <body> while it stays part of this
  // component, so it keeps its state and props.
  const floating = createPortal(
    <div className={`companion-float companion-float-${place}`} ref={floatRef}>
      <button
        className="companion"
        onClick={() => (place === "slot" ? setPickerOpen(!pickerOpen) : fidget())}
        onMouseEnter={() => lively && !reaction && react("hop")}
        title={
          place !== "slot"
            ? (name ?? undefined)
            : companion
              ? "Change, evolve or update your companion"
              : "Catch a Pokémon to get a companion"
        }
        aria-label={name ? `Companion: ${name}` : "No companion yet"}
        aria-expanded={place === "slot" ? pickerOpen : undefined}
      >
        <div className={`companion-stage ${mood}`} ref={stageRef}>
          <span className="companion-shadow" aria-hidden />
          {companion ? (
            <div className="companion-follow" ref={followRef}>
              <div className="companion-face" ref={faceRef}>
                <div
                  className={`companion-react ${reaction ? `companion-react-${reaction}` : ""}`}
                  // Only this element's own animation ends a reaction (not the idle bob inside it).
                  onAnimationEnd={(e) => e.target === e.currentTarget && reaction !== "evolving" && setReaction(null)}
                >
                  <div className="companion-idle">
                    {evolvingFrom ? (
                      <span className="companion-evolution">
                        <Sprite species={evolvingFrom} size={96} className="evo-old" />
                        <Sprite species={companion.species} size={96} className="evo-new" />
                      </span>
                    ) : (
                      <Sprite species={companion.species} size={96} className="companion-sprite" />
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <span className="companion-empty">
              <ItemIcon item="Poké Ball" size={40} />
            </span>
          )}
          {mood === "sleepy" && !isDead && (
            <span className="companion-zzz" aria-hidden>
              z z z
            </span>
          )}
          {bursts.map((b) => (
            <Particles key={b.id} burst={b} />
          ))}
        </div>
      </button>
    </div>,
    document.body,
  );

  return (
    <div className="stat-block companion-block">
      <span className="stat-label">Companion</span>
      {/* Keeps the companion's room in the stats bar; the floating layer draws it on top. */}
      <button
        className="companion-slot"
        onClick={() => setPickerOpen(!pickerOpen)}
        aria-expanded={pickerOpen}
        tabIndex={-1}
      >
        <div className="companion-slot-stage" ref={slotRef} />
        <span className="companion-name">
          {companion ? (
            <>
              <strong>{name}</strong>
              {isDead ? " · fainted" : companion.nickname ? ` · ${companion.species}` : ""}
            </>
          ) : (
            "No companion yet"
          )}
        </span>
      </button>
      {place === "slot" && picker}
      {floating}
    </div>
  );
}

/** A burst of particles flying out from the companion; each gets a random direction. */
function Particles({ burst }: { burst: Burst }) {
  // Random values are fixed once per burst, not on every render.
  const [pieces] = useState(() =>
    Array.from({ length: burst.count }, (_, i) => {
      const angle = (i / burst.count) * Math.PI * 2 + Math.random() * 0.6;
      const distance = burst.kind === "sweat" ? 30 : 50 + Math.random() * 60;
      const glyphs = PARTICLE_GLYPHS[burst.kind];
      return {
        glyph: glyphs[i % glyphs.length],
        style: {
          "--dx": `${Math.cos(angle) * distance}px`,
          // Hearts and sweat drift up; sparkles and stars fly every way.
          "--dy": `${burst.kind === "heart" ? -40 - Math.random() * 50 : burst.kind === "sweat" ? -20 : Math.sin(angle) * distance}px`,
          "--rot": `${Math.random() * 360 - 180}deg`,
          "--delay": `${Math.random() * 0.15}s`,
          "--size": `${10 + Math.random() * 10}px`,
          color: burst.colors[i % burst.colors.length],
        } as CSSProperties,
      };
    }),
  );
  return (
    <span className={`particles particles-${burst.kind}`} aria-hidden>
      {pieces.map((p, i) => (
        <span key={i} className="particle" style={p.style}>
          {p.glyph}
        </span>
      ))}
    </span>
  );
}

interface PickerProps {
  companion?: Encounter;
  caught: Encounter[];
  generation?: number;
  /** Evolutions are randomized: Evolve takes any species */
  evolvesToAny?: boolean;
  onClose: () => void;
  onChoose: (pokemonId: string) => void;
  onEvolve: (pokemonId: string, species: string) => void;
  onDie: (pokemonId: string, death: Death) => void;
  onRevive: (pokemonId: string) => void;
}

/** The little panel under the companion: evolve it, record its death, or pick another. */
function CompanionPicker({ companion, caught, generation, evolvesToAny, onClose, onChoose, onEvolve, onDie, onRevive }: PickerProps) {
  const [mode, setMode] = useState<"main" | "evolve" | "die">("main");
  const ref = useRef<HTMLDivElement>(null);
  const alive = caught.filter((e) => pokemonStatus(e) !== "dead");
  const fallen = caught.filter((e) => pokemonStatus(e) === "dead");
  const isDead = companion ? pokemonStatus(companion) === "dead" : false;
  const evolutions = companion && !isDead ? evolutionsOf(companion.species, generation) : [];

  // Clicking anywhere else, or Escape, closes it.
  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (ref.current && !ref.current.contains(target) && !(target as Element).closest?.(".companion, .companion-slot"))
        onClose();
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div className="companion-picker" ref={ref} role="dialog" aria-label="Companion">
      {companion && (
        <section className="picker-current">
          <Sprite species={companion.species} size={48} />
          <div>
            <strong>{companion.nickname ?? companion.species}</strong>
            <span className="picker-meta">
              {companion.nickname && `${companion.species} · `}
              {companion.location}
              {companion.level !== undefined && ` · Lv. ${companion.level}`}
              {companion.evolvedFrom?.length ? ` · was ${companion.evolvedFrom.join(" → ")}` : ""}
            </span>
          </div>
          <div className="picker-actions">
            {!isDead && (evolvesToAny || evolutions.length > 0) && (
              <button className="button-small" onClick={() => setMode(mode === "evolve" ? "main" : "evolve")}>
                Evolve…
              </button>
            )}
            {isDead ? (
              <button className="button-small" onClick={() => onRevive(companion.id)} title="Undo: it didn't die">
                Undo death
              </button>
            ) : (
              <button className="button-small button-small-danger" onClick={() => setMode(mode === "die" ? "main" : "die")}>
                Died…
              </button>
            )}
          </div>
        </section>
      )}

      {companion && mode === "evolve" && (
        <section className="picker-evolve">
          <span className="stat-label">Evolved into</span>
          <EvolvePicker
            options={evolvesToAny ? null : evolutions}
            speciesOptions={speciesUpTo(generation)}
            spriteSize={40}
            onPick={(species) => onEvolve(companion.id, species)}
          />
        </section>
      )}

      {companion && mode === "die" && (
        <DeathForm defaultLevel={companion.level} onConfirm={(death) => onDie(companion.id, death)} onCancel={() => setMode("main")} />
      )}

      <section>
        <span className="stat-label">{alive.length ? "Choose a companion" : "No living Pokémon to choose"}</span>
        <div className="picker-grid">
          {alive.map((pokemon) => (
            <button
              key={pokemon.id}
              className={`picker-mon ${pokemon.id === companion?.id ? "current" : ""}`}
              onClick={() => onChoose(pokemon.id)}
              title={`${pokemon.species} · ${pokemon.location}`}
            >
              <Sprite species={pokemon.species} size={40} />
              <span>{pokemon.nickname ?? pokemon.species}</span>
            </button>
          ))}
        </div>
      </section>

      {fallen.length > 0 && (
        <section className="picker-fallen">
          <span className="stat-label">Fallen · {fallen.length}</span>
          <div className="picker-grid">
            {fallen.map((pokemon) => (
              <span key={pokemon.id} className="picker-mon fallen" title={pokemon.death?.cause || pokemon.species}>
                <Sprite species={pokemon.species} size={32} />
                <span>{pokemon.nickname ?? pokemon.species}</span>
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
