import { useMemo, useState, type ReactNode } from "react";
import type { Area } from "../data/encounterData";
import { KIND_LABELS, milestoneName, type Milestone } from "../data/milestones";
import type { PickedSave } from "../saveFiles";
import type { SavePokemon } from "../saves/types";
import {
  applySync,
  battlesWon,
  gameMismatch,
  graveyardBoxesOf,
  linkSave,
  planSync,
  suggestCaughtAt,
  tickedByDefault,
  trainerMismatch,
  UNKNOWN_LOCATION,
  type CaughtAt,
  type SyncChange,
  type SyncItem,
} from "../sync";
import type { Run } from "../types";
import { Modal } from "./Modal";
import { SaveSummary } from "./SavePicker";
import { Sprite } from "./Sprite";

interface SyncReviewProps {
  run: Run;
  picked: PickedSave;
  /** The run's game's generation (a ROM hack's base game), to flag a save from another game */
  generation?: number;
  /** The run's ROM hack, to flag a save from the base game or another hack */
  hack?: { id: string; name: string };
  /** The game's areas, to say where new Pokémon were caught. Empty when there's no data. */
  areas: Area[];
  /** The run's major battles in story order (for the player's character), or null without data */
  milestones?: Milestone[] | null;
  onApply: (run: Run) => void;
  onClose: () => void;
}

/** The species once an update's evolution is applied */
function speciesAfter(item: Extract<SyncItem, { kind: "update" }>): string {
  const evolution = item.changes.find((c) => c.field === "species");
  return evolution?.field === "species" ? evolution.to : item.encounter.species;
}

/** "Rattata (Alolan)" when the save says it's a form */
const speciesLabel = (item: Extract<SyncItem, { kind: "new" }>) =>
  item.pokemon.formName ? `${item.species} (${item.pokemon.formName})` : item.species;

const placeLabel = (p: SavePokemon) => (p.place.kind === "party" ? "Party" : `Box ${p.place.box}`);

function changeLabel(change: SyncChange): string {
  if (change.field === "species") return `Evolved: ${change.from} → ${change.to}`;
  if (change.field === "nickname") return change.from ? `Renamed: ${change.from} → ${change.to}` : `Nicknamed ${change.to}`;
  return "Died (in a graveyard box)";
}

/**
 * What a save would change in the run, to tick or untick before anything is written. Nothing
 * happens until "Apply"; afterwards "Undo last sync" on the run's page puts it all back.
 */
export function SyncReview({ run, picked, generation, hack, areas, milestones, onApply, onClose }: SyncReviewProps) {
  const { save, fileName } = picked;
  const [graveyard, setGraveyard] = useState<number[]>(() => graveyardBoxesOf(run.save));
  const plan = useMemo(() => planSync(run, save, graveyard), [run, save, graveyard]);
  const [unticked, setUnticked] = useState<Set<string>>(
    () => new Set(plan.items.filter((i) => !tickedByDefault(i, run.save)).map((i) => i.key)),
  );
  // Where new Pokémon were caught: worked out from the save, then whatever the player picks instead
  const suggested = useMemo(() => suggestCaughtAt(plan.items, save, areas, run), [plan, save, areas, run]);
  const [chosen, setChosen] = useState<Record<string, CaughtAt>>({});
  const caughtAt: Record<string, CaughtAt | undefined> = { ...suggested, ...chosen };

  // Battles the save's badges say are won: ticked unless the player unticks them
  const battles = useMemo(() => (milestones ? battlesWon(save, milestones, run.defeated ?? []) : []), [save, milestones, run.defeated]);
  const [skippedBattles, setSkippedBattles] = useState<Set<string>>(new Set());
  const wonBattles = battles.filter((b) => !skippedBattles.has(b.id));

  const ticked = new Set(plan.items.map((i) => i.key).filter((k) => !unticked.has(k)));
  const newItems = plan.items.filter((i) => i.kind === "new");
  const updates = plan.items.filter((i) => i.kind === "update");
  const unidentified = save.unidentified
    ? `${save.unidentified} Pokémon in this save couldn't be identified, so they aren't listed. NuzDiary may not know how this game numbers its Pokémon yet.`
    : null;
  const mismatch = gameMismatch(save, run.gameId, generation, hack);
  // A save from another game would log wrong or unreadable Pokémon: nothing is listed until the player insists
  const [syncAnyway, setSyncAnyway] = useState(false);
  const blocked = !!mismatch && !syncAnyway;
  // The wrong game explains Pokémon it can't identify, so that note would only repeat it
  const warnings = [mismatch, trainerMismatch(save, run.save), mismatch ? null : unidentified].filter(Boolean);
  // Pokémon already logged on an area, so the picker can show it's taken
  const usedAreas = new Set(run.encounters.map((e) => e.areaId).filter(Boolean));

  function toggle(key: string) {
    setUnticked((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function apply() {
    const linked = { ...linkSave(picked, run.save), graveyardBoxes: graveyard, graveyardBox: undefined };
    const won = { won: wonBattles.map((b) => b.id), milestones: milestones ?? [] };
    onApply(applySync(run, plan, ticked, caughtAt, linked, new Date(), won));
  }

  function toggleGraveyard(box: number) {
    setGraveyard((current) => (current.includes(box) ? current.filter((b) => b !== box) : [...current, box].sort((x, y) => x - y)));
  }

  // The save's PC boxes: tick the ones you keep dead Pokémon in
  const graveyardField = (
    <fieldset className="sync-graveyard">
      <legend>Graveyard boxes</legend>
      <p className="sync-graveyard-hint">
        Tick the boxes you move fainted Pokémon to: everything in them is recorded as dead. Leave them all unticked if you
        don't keep one.
      </p>
      <div className="graveyard-grid">
        {save.boxes.map((mons, i) => {
          const box = i + 1;
          const on = graveyard.includes(box);
          return (
            <label key={box} className={`graveyard-box ${on ? "selected" : ""} ${mons.length ? "" : "empty"}`}>
              <input type="checkbox" checked={on} onChange={() => toggleGraveyard(box)} />
              <span className="graveyard-box-name">
                {on && <span aria-hidden>🪦 </span>}Box {box}
              </span>
              <small>{mons.length ? `${mons.length} Pokémon` : "Empty"}</small>
            </label>
          );
        })}
      </div>
    </fieldset>
  );

  const row = (item: SyncItem, body: ReactNode) => (
    <li key={item.key} className={`sync-item ${ticked.has(item.key) ? "" : "sync-item-off"}`}>
      <input type="checkbox" checked={ticked.has(item.key)} onChange={() => toggle(item.key)} aria-label="Include this change" />
      {body}
    </li>
  );

  return (
    <Modal title="Sync from save" backLabel="Run Overview" onClose={onClose} className="sync-review">
      <div className="sync-source">
        <SaveSummary save={save} />
        <small className="save-file-name">{fileName}</small>
      </div>
      {warnings.map((w) => (
        <p key={w} className="sync-warning" role="alert">
          {w}
        </p>
      ))}
      {blocked ? (
        <p className="sync-blocked">
          Nothing from this save is listed, so the run can't be filled in with the wrong Pokémon. Pick the run's own save
          instead, or sync this one anyway if you're sure it's the right file.
        </p>
      ) : (
        <>
          {graveyardField}

          {newItems.length > 0 && (
            <section className="sync-section">
              <h3 className="section-title">New Pokémon · {newItems.length}</h3>
              <ul className="sync-list">
                {newItems.map(
                  (item) =>
                    item.kind === "new" &&
                    row(
                      item,
                      <>
                        <Sprite species={item.species} size={68} />
                        <span className="sync-item-text">
                          <strong>
                            {item.pokemon.isNicknamed ? `${item.pokemon.nickname} (${speciesLabel(item)})` : speciesLabel(item)}
                          </strong>
                          <small>
                            Lv. {item.pokemon.level} · {placeLabel(item.pokemon)}
                            {item.dead && " · dead"}
                            {item.traded && ` · caught by ${item.pokemon.otName || "someone else"}`}
                            {!item.traded && run.save?.leftOut?.includes(item.pokemon.pid) && " · left out last time"}
                          </small>
                        </span>
                        {areas.length === 0 ? (
                          caughtAt[item.key] && <span className="sync-met">{caughtAt[item.key]!.location}</span>
                        ) : (
                          <select
                            className="sync-area"
                            value={caughtAt[item.key]?.areaId ?? ""}
                            onChange={(e) => {
                              const area = areas.find((a) => a.id === e.target.value);
                              // "" keeps the save's place name, when it isn't one of the run's areas
                              const place = suggested[item.key]?.areaId ? UNKNOWN_LOCATION : (suggested[item.key]?.location ?? UNKNOWN_LOCATION);
                              setChosen((c) => ({ ...c, [item.key]: area ? { location: area.name, areaId: area.id } : { location: place } }));
                            }}
                            aria-label="Where it was caught"
                          >
                            <option value="">
                              {suggested[item.key] && !suggested[item.key]!.areaId
                                ? `${suggested[item.key]!.location} (not on the roadmap)`
                                : UNKNOWN_LOCATION}
                            </option>
                            {areas.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name}
                                {usedAreas.has(a.id) ? " (already has an encounter)" : ""}
                              </option>
                            ))}
                          </select>
                        )}
                      </>,
                    ),
                )}
              </ul>
            </section>
          )}

          {updates.length > 0 && (
            <section className="sync-section">
              <h3 className="section-title">Changes to your Pokémon · {updates.length}</h3>
              <ul className="sync-list">
                {updates.map(
                  (item) =>
                    item.kind === "update" &&
                    row(
                      item,
                      <>
                        <Sprite species={speciesAfter(item)} size={68} />
                        <span className="sync-item-text">
                          <strong>{item.encounter.nickname || item.encounter.species}</strong>
                          <small>{item.changes.map(changeLabel).join(" · ")}</small>
                        </span>
                      </>,
                    ),
                )}
              </ul>
            </section>
          )}

          {battles.length > 0 && (
            <section className="sync-section">
              <h3 className="section-title">Battles won · {battles.length}</h3>
              <p className="sync-graveyard-hint">
                From the save's {save.badges.filter(Boolean).length} badges: their gym leaders, and the battles listed before
                the latest one. Untick any you skipped.
              </p>
              <ul className="sync-list">
                {battles.map((battle) => {
                  const on = !skippedBattles.has(battle.id);
                  return (
                    <li key={battle.id} className={`sync-item ${on ? "" : "sync-item-off"}`}>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() =>
                          setSkippedBattles((current) => {
                            const next = new Set(current);
                            if (next.has(battle.id)) next.delete(battle.id);
                            else next.add(battle.id);
                            return next;
                          })
                        }
                        aria-label="Mark this battle as won"
                      />
                      <span className="sync-item-text">
                        <strong>{milestoneName(battle, run.playingAs)}</strong>
                        <small>
                          {KIND_LABELS[battle.kind]}
                          {battle.location && ` · ${battle.location}`}
                        </small>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {plan.items.length === 0 && battles.length === 0 && <p className="sync-empty">The run is already up to date with this save.</p>}
        </>
      )}

      <footer className="sync-footer">
        <span className="sync-footer-note">
          {!blocked && plan.unchanged > 0 && `${plan.unchanged} Pokémon already up to date. `}
          {!blocked && "You can undo this from the run's page."}
        </span>
        <button className="button-secondary" onClick={onClose}>
          Cancel
        </button>
        {blocked ? (
          <button className="button-secondary" onClick={() => setSyncAnyway(true)}>
            Sync it anyway
          </button>
        ) : (
          <button className="button-primary" onClick={apply}>
            {ticked.size + wonBattles.length
              ? `Apply ${ticked.size + wonBattles.length} change${ticked.size + wonBattles.length === 1 ? "" : "s"}`
              : "Mark as synced"}
          </button>
        )}
      </footer>
    </Modal>
  );
}
