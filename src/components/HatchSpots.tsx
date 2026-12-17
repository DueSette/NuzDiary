import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { Area } from "../data/encounterData";
import { hatchSpots } from "../data/hatchSpots";
import type { Encounter } from "../types";
import { Modal } from "./Modal";
import { SpeciesLink } from "./PokemonInfo";
import { Sprite } from "./Sprite";

interface HatchSpotsProps {
  /** The game the run (or its hack) is built on, and the hack, for its places */
  baseGameId: string;
  hackId?: string;
  areas: Area[];
  encounters: Encounter[];
  /** Species names for the hatched-Pokémon box */
  speciesOptions: string[];
  /** Record a Pokémon hatched at a place with no encounters (it joins the run like a catch) */
  onHatch: (spot: string, species: string, nickname?: string) => void;
  /** Give a hatched Pokémon a nickname (empty clears it) */
  onRename: (encounterId: string, nickname: string) => void;
  onRemoveHatch: (encounterId: string) => void;
}

/**
 * A button opening the list of the game's places with no encounters: hatching an egg there
 * gives it that place as where it was met, without using up an area.
 */
export function HatchSpotsButton(props: HatchSpotsProps) {
  const {
    baseGameId,
    hackId,
    areas,
    encounters,
    speciesOptions,
    onHatch,
    onRename,
    onRemoveHatch,
  } = props;
  const [open, setOpen] = useState(false);
  const spots = useMemo(
    () => hatchSpots(baseGameId, hackId, areas),
    [baseGameId, hackId, areas],
  );
  if (!spots?.length) return null;
  // What's recorded at each spot: hatched here, or synced from a save that says it was met here
  const hatchedAt = (spot: string) =>
    encounters.filter((e) => e.location.toLowerCase() === spot.toLowerCase());
  const used = spots.filter((spot) => hatchedAt(spot).length).length;
  return (
    <>
      <button
        className="run-dock-button"
        onClick={() => setOpen(true)}
        title="Places with no encounters, for hatching eggs"
      >
        <span aria-hidden>🥚</span> Hatching spots
      </button>
      {/* Drawn on the page itself: inside the bottom bar, its transform would trap the popup */}
      {open &&
        createPortal(
          <Modal
            title="Hatching spots"
            backLabel="Run Overview"
            onClose={() => setOpen(false)}
            className="hatch-spots"
          >
            <p className="hatch-spots-intro">
              Places with nothing to catch. A Pokémon hatched here has this
              place as where it was met, so it doesn't use up an area's
              encounter. Taken from the games' list of places, minus the areas
              with encounters on the roadmap. {used}/{spots.length} used.
            </p>
            <datalist id="hatch-species-options">
              {speciesOptions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            <ul className="hatch-spots-list">
              {spots.map((spot) => (
                <HatchSpot
                  key={spot}
                  spot={spot}
                  hatched={hatchedAt(spot)}
                  speciesOptions={speciesOptions}
                  onHatch={(species, nickname) => onHatch(spot, species, nickname)}
                  onRename={onRename}
                  onRemove={onRemoveHatch}
                />
              ))}
            </ul>
          </Modal>,
          document.body,
        )}
    </>
  );
}

/** One hatching spot: what hatched there, or a box to record it */
function HatchSpot(props: {
  spot: string;
  hatched: Encounter[];
  speciesOptions: string[];
  onHatch: (species: string, nickname?: string) => void;
  onRename: (encounterId: string, nickname: string) => void;
  onRemove: (encounterId: string) => void;
}) {
  const { spot, hatched, speciesOptions, onHatch, onRename, onRemove } = props;
  const [species, setSpecies] = useState("");
  const [nickname, setNickname] = useState("");
  const match = speciesOptions.find(
    (name) => name.toLowerCase() === species.trim().toLowerCase(),
  );
  return (
    <li
      className={hatched.length ? "hatch-spot hatch-spot-used" : "hatch-spot"}
    >
      <span className="hatch-spot-name">{spot}</span>
      {hatched.map((e) => (
        <span key={e.id} className="hatch-spot-mon">
          <Sprite species={e.species} size={44} />
          <SpeciesLink species={e.species} />
          {/* Saved when you leave the box or press Enter */}
          <input
            key={e.nickname ?? ""}
            className="hatch-spot-nickname"
            defaultValue={e.nickname ?? ""}
            placeholder="Nickname"
            aria-label={`Nickname for ${e.species}`}
            onBlur={(event) => {
              const value = event.target.value.trim();
              if (value !== (e.nickname ?? "")) onRename(e.id, value);
            }}
            onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
          />
          <button
            className="hatch-spot-remove"
            onClick={() => onRemove(e.id)}
            title="Remove from the run"
            aria-label={`Remove ${e.species}`}
          >
            ✕
          </button>
        </span>
      ))}
      {!hatched.length && (
        <form
          className="hatch-spot-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!match) return;
            onHatch(match, nickname.trim() || undefined);
            setSpecies("");
            setNickname("");
          }}
        >
          <input
            value={species}
            onChange={(event) => setSpecies(event.target.value)}
            placeholder="What hatched?"
            list="hatch-species-options"
            aria-label={`Pokémon hatched at ${spot}`}
          />
          <input
            className="hatch-spot-nickname"
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="Nickname"
            aria-label={`Nickname for the Pokémon hatched at ${spot}`}
          />
          <button className="button-small" type="submit" disabled={!match}>
            Add
          </button>
        </form>
      )}
    </li>
  );
}
