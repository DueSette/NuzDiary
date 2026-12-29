// The small "calc" button on each trainer: opens the game's damage calculator on that fight, with
// the run's Pokémon. Only games with a reliable calc that can be opened on a trainer get it
// (calcFor), so RunDetail provides the context and the button draws nothing elsewhere.

import { isTauri } from "@tauri-apps/api/core";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { canWatchSaves, readSaveAt } from "../saveFiles";
import { cubedCalcFor, cubedCalcLink, openExternal, rememberedSave, rememberSave, type CalcTrainer } from "../cubedCalcs";
import { kinglerCalcLink, kinglerGameFor, kinglerTrainers } from "../kinglerCalc";
import { randomizedIn, type RandomizedPart } from "../data/randomizer";
import type { Run } from "../types";

interface CalcSite {
  /** Shown in the button's tooltip, e.g. "the Inclement Emerald calc" */
  name: string;
  /** False when only the fight opens, without the run's Pokémon */
  sendsTeam?: boolean;
  open: (trainer: CalcTrainer) => Promise<string | null>;
  /** Loads what open needs ahead of the first click */
  prepare?: () => void;
}

/** The save's latest contents for the run: re-read in the desktop app, else the last one read here */
async function latestSave(run: Run) {
  const path = canWatchSaves ? run.save?.path : undefined;
  if (path) {
    const picked = await readSaveAt(path, { game: run.gameId, hack: run.hackId }).catch(() => null);
    if (picked) rememberSave(run.id, picked.save);
  }
  return rememberedSave(run.id);
}

const CALC_NEEDS: RandomizedPart[] = ["trainers", "types", "stats", "abilities"];

/** The calc for the run's game, or null when none can be opened on a trainer */
function calcFor(run: Run): CalcSite | null {
  // The calcs only know the original game: with these changed, their numbers would be wrong
  const randomized = randomizedIn(run);
  if (CALC_NEEDS.some((part) => randomized.has(part))) return null;
  const cubed = cubedCalcFor(run);
  if (cubed) {
    return {
      name: `the ${cubed.name} calc`,
      sendsTeam: cubed.sendsTeam,
      // The team's builds come from the save: re-read in the desktop app, else the last one read
      // here. Without one the calc still opens on the trainer.
      async open(trainer) {
        const link = cubedCalcLink(run, cubed, cubed.sendsTeam ? await latestSave(run) : undefined, trainer);
        if (!(await openExternal(link.url))) return "Your browser blocked the new tab. Allow pop-ups for NuzDiary and try again.";
        if (!cubed.sendsTeam) return null;
        if (link.sent === 0) return run.save ? "Opened without your team: sync from your save first." : "Opened without your team: link your save to send it.";
        return null;
      },
    };
  }
  const game = kinglerGameFor(run);
  if (game) {
    return {
      name: "KinglerChamp's Vanilla Nuzlocke Calc",
      prepare: () => void kinglerTrainers(game).catch(() => {}),
      async open(trainer) {
        // The trainer list loads first, and a browser blocks tabs opened that late: open an empty
        // one now and send it to the calc once the link is ready.
        const tab = isTauri() ? null : window.open("", "_blank");
        if (!isTauri() && !tab) return "Your browser blocked the new tab. Allow pop-ups for NuzDiary and try again.";
        try {
          const [trainers, save] = await Promise.all([kinglerTrainers(game), latestSave(run)]);
          const link = kinglerCalcLink(run, game, trainers, trainer, save);
          if (tab) {
            tab.opener = null;
            tab.location.href = link.url;
          } else await openExternal(link.url);
          if (!link.found) return `Couldn't find ${trainer.name} in the calc's list, so pick them there by hand.`;
          if (!link.pasted) return "You have no living Pokémon logged yet, so only the trainer was sent.";
          const press = "Your Pokémon are in the calc's import box: press Import there to load them.";
          return link.guessedLevels
            ? `${press} Levels you haven't synced from a save are set to the trainer's highest.`
            : press;
        } catch (error) {
          tab?.close();
          throw error;
        }
      },
    };
  }
  return null;
}

const CalcContext = createContext<{ site: CalcSite; setNote: (note: string | null) => void } | null>(null);

/** Gives the run's trainer buttons their calc, and shows a note when one couldn't send everything */
export function CalcProvider({ run, children }: { run: Run; children: ReactNode }) {
  const site = calcFor(run);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => site?.prepare?.(), [run.gameId, run.hackId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!site) return <>{children}</>;
  return (
    <CalcContext.Provider value={{ site, setNote }}>
      {children}
      {note && (
        <p className="calc-toast" role="status">
          {note}
          <button className="button-link" onClick={() => setNote(null)} aria-label="Dismiss">
            ✕
          </button>
        </p>
      )}
    </CalcContext.Provider>
  );
}

/** A small button that opens the calc on this trainer; nothing when the game has no calc */
export function CalcButton({ trainer }: { trainer: CalcTrainer }) {
  const calc = useContext(CalcContext);
  if (!calc) return null;
  return (
    <button
      type="button"
      className="calc-button"
      title={`Open ${trainer.name} in ${calc.site.name}${calc.site.sendsTeam === false ? "" : ", with your team"}`}
      aria-label={`Open ${trainer.name} in ${calc.site.name}`}
      onClick={(event) => {
        event.stopPropagation();
        calc.site.open(trainer).then(calc.setNote, (e) => calc.setNote(String(e)));
      }}
    >
      calc
    </button>
  );
}
