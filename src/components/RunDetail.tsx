import { useEffect, useState, type ChangeEvent } from "react";
import { imageFileToDataUrl, loadArt, removeArt, saveArt } from "../art";
import { loadEncounterData, speciesUpTo, type EncounterData } from "../data/encounterData";
import { findGame } from "../data/games";
import { findHack } from "../data/hacks";
import { charactersFor } from "../data/characters";
import {
  aceLabel,
  loadMilestones,
  milestoneName,
  milestonesFor,
  milestoneSprites,
  starterType,
  teamFor,
  type MilestoneData,
} from "../data/milestones";
import { difficultySuffix, formatDate, runGameLabel, STATUS_LABELS } from "../labels";
import { clearPendingSync, pendingSync, type PickedSave } from "../saveFiles";
import type { Encounter, Run, RunStatus } from "../types";
import { Backdrop } from "./Backdrop";
import { EncounterForm } from "./EncounterForm";
import { EncounterTable } from "./EncounterTable";
import { GameBadge } from "./GameBadge";
import { Modal } from "./Modal";
import { PageHeader } from "./PageHeader";
import { evolve, recordDeath, revive } from "../party";
import { PokemonInfoProvider, type Catching } from "./PokemonInfo";
import { RunRules } from "./RunRules";
import { Roadmap } from "./Roadmap";
import { RunMilestones } from "./RunMilestones";
import { RunStats } from "./RunStats";
import { RunSyncBar } from "./RunSyncBar";
import { SyncReview } from "./SyncReview";
import { StatusBadge } from "./StatusBadge";

interface RunDetailProps {
  run: Run;
  /** Called with a changed copy of the run; the parent replaces the old one. */
  onChange: (run: Run) => void;
  onBack: () => void;
  /** Deletes the run for good (after the user confirms here) */
  onDelete: () => void;
}

const STATUSES: RunStatus[] = ["active", "won", "failed", "abandoned"];

/** Which part of the run screen is showing. */
type View = "overview" | "new-encounter";

/** The screen for a single run: progress at the top, then encounters, the encounter form or the box. */
export function RunDetail({ run, onChange, onBack, onDelete }: RunDetailProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // A save being reviewed: one picked on the New Run page opens straight away
  const [syncing, setSyncing] = useState<PickedSave | null>(() => pendingSync(run.id) ?? null);
  const game = findGame(run.gameId);
  const [view, setView] = useState<View>("overview");
  // The area to start the New Encounter page on, when opened from the roadmap.
  const [logAreaId, setLogAreaId] = useState<string | undefined>();
  const [artUrl, setArtUrl] = useState<string | null>(null);
  const [artError, setArtError] = useState<string | null>(null);
  // The game's (or ROM hack's) areas and encounters. "loading" until the file has arrived.
  const [encounterData, setEncounterData] = useState<EncounterData | null | "loading">("loading");
  const hack = findHack(run.hackId);
  // Ruby/Sapphire/Emerald: who you play as decides who your rival is.
  const characters = charactersFor(run.gameId);
  const datasetId = hack?.id ?? run.gameId;
  const generation = hack?.generation ?? game?.generation;

  // Major battles in story order, for the same game or hack. null when there's no data.
  const [milestoneData, setMilestoneData] = useState<MilestoneData | null>(null);
  // Leaves out battles against the player's own character (see onlyAs in milestones.ts).
  const milestones = milestoneData && milestonesFor(milestoneData.milestones, run.playingAs);
  useEffect(() => {
    let cancelled = false;
    loadMilestones(datasetId, run.difficulty)
      .then((data) => !cancelled && setMilestoneData(data))
      .catch(() => !cancelled && setMilestoneData(null));
    return () => {
      cancelled = true;
    };
  }, [datasetId, run.difficulty]);

  const defeated = run.defeated ?? [];
  const starter = starterType(run.encounters);
  const nextMilestone = milestones?.find((m) => !defeated.includes(m.id));
  function toggleMilestone(id: string) {
    const isDefeated = defeated.includes(id);
    const nowDefeated = isDefeated ? defeated.filter((d) => d !== id) : [...defeated, id];
    // Badges follow beaten gyms; the run list shows the count without loading milestones.
    const gyms = milestones?.filter((m) => m.kind === "gym-leader" && nowDefeated.includes(m.id)).length;
    onChange({ ...run, defeated: nowDefeated, badges: gyms ?? run.badges });
  }

  useEffect(() => {
    let cancelled = false;
    setEncounterData("loading");
    loadEncounterData(datasetId)
      .then((data) => !cancelled && setEncounterData(data))
      .catch(() => !cancelled && setEncounterData(null));
    return () => {
      cancelled = true;
    };
  }, [datasetId]);

  // Load this game's artwork whenever the game changes.
  useEffect(() => {
    let cancelled = false; // ignore a slow answer that arrives after we've moved on
    loadArt(run.gameId)
      .then((url) => !cancelled && setArtUrl(url))
      .catch(() => !cancelled && setArtUrl(null));
    return () => {
      cancelled = true;
    };
  }, [run.gameId]);

  async function handleArtPicked(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so picking the same file again still triggers a change
    if (!file) return;
    try {
      const url = await imageFileToDataUrl(file);
      await saveArt(run.gameId, url);
      setArtUrl(url);
      setArtError(null);
    } catch (error) {
      setArtError(`Couldn't use that image: ${error}`);
    }
  }

  async function handleArtRemoved() {
    await removeArt(run.gameId).catch(() => {});
    setArtUrl(null);
  }

  function closeSync() {
    clearPendingSync(run.id);
    setSyncing(null);
  }

  function setEncounters(encounters: Encounter[]) {
    onChange({ ...run, encounters });
  }

  function logEncounter(areaId?: string) {
    setLogAreaId(areaId);
    setView("new-encounter");
  }

  function addEncounter(encounter: Encounter) {
    // Catches always start in the box; the player picks the party themselves.
    const added = encounter.outcome === "caught" ? { ...encounter, status: "box" as const } : encounter;
    setEncounters([...run.encounters, added]);
    setView("overview");
  }

  // "Caught it!" in a route Pokémon's info panel: straight into the box, like any catch
  const catching: Catching = {
    encounterIn: (area) =>
      run.encounters.find((e) => e.areaId === area.id || (!e.areaId && e.location.toLowerCase() === area.name.toLowerCase())),
    onCatch: (species, area) =>
      setEncounters([...run.encounters, { id: crypto.randomUUID(), location: area.name, areaId: area.id, species, outcome: "caught", status: "box" }]),
  };

  // New Encounter opens as a popup over the overview, which stays behind it.
  const backToOverview = { backLabel: "Run Overview", onClose: () => setView("overview") };
  let popup = null;
  if (view === "new-encounter") {
    popup = (
      <Modal title="New Encounter" {...backToOverview}>
        {encounterData === "loading" ? null : (
          <EncounterForm
            data={encounterData}
            speciesOptions={speciesUpTo(generation)}
            existing={run.encounters}
            ownedSpecies={run.encounters.filter((e) => e.outcome === "caught").map((e) => e.species)}
            onAdd={addEncounter}
            onCancel={() => setView("overview")}
            initialAreaId={logAreaId}
          />
        )}
      </Modal>
    );
  }

  const caughtCount = run.encounters.filter((e) => e.outcome === "caught").length;
  const content = (
    <>
      <RunRules run={run} />
      <button className="button-primary new-encounter-button" onClick={() => logEncounter()}>
        + New encounter
      </button>
      {encounterData && encounterData !== "loading" ? (
        // The game in story order: areas with their encounters, and the battles between them.
        <Roadmap
          datasetId={datasetId}
          areas={encounterData.areas}
          milestones={milestones ?? []}
          defeated={defeated}
          encounters={run.encounters}
          starter={starter}
          playingAs={run.playingAs}
          onToggleMilestone={toggleMilestone}
          onLogEncounter={logEncounter}
        />
      ) : (
        milestones && (
          <RunMilestones
            milestones={milestones}
            defeated={defeated}
            starter={starter}
            playingAs={run.playingAs}
            onToggle={toggleMilestone}
          />
        )
      )}
      <details className="encounter-log">
        <summary className="section-title">
          Encounter log · {run.encounters.length} recorded, {caughtCount} caught
        </summary>
        <EncounterTable
          encounters={run.encounters}
          onRemove={(id) => setEncounters(run.encounters.filter((e) => e.id !== id))}
          generation={generation}
          onEvolve={(id, species) => setEncounters(evolve(run.encounters, id, species))}
          onDie={(id, death) => setEncounters(recordDeath(run.encounters, id, death))}
          onRevive={(id) => setEncounters(revive(run.encounters, id))}
          onAdd={() => logEncounter()}
        />
      </details>
    </>
  );

  return (
    // Everything inside can show a Pokémon's Pokédex entry (see PokemonInfo.tsx).
    <PokemonInfoProvider datasetId={datasetId} trainerStats={milestoneData?.trainerStats ?? null} catching={catching}>
      <div className="run-detail">
        <Backdrop game={game} hack={hack} artUrl={artUrl} />

        <PageHeader title="Run Overview" backLabel="Runs" onBack={onBack} />

        <header className={`run-detail-header run-header-${run.status}`}>
          {game && <GameBadge game={game} hack={hack} />}
          <div className="run-info">
            <StatusBadge status={run.status} size="large" />
            <h2>{run.name}</h2>
            <p className="run-meta">
              Pokémon {runGameLabel(run)}
              {difficultySuffix(run)} · started {formatDate(run.startedOn)}
            </p>
            <div className="art-controls">
              {/* A <label> wrapping a hidden file input: clicking the text opens the file picker. */}
              <label className="button-link">
                {artUrl ? "Change background" : "Set background image"}
                <input type="file" accept="image/*" onChange={handleArtPicked} hidden />
              </label>
              {artUrl && (
                <button className="button-link" onClick={handleArtRemoved}>
                  Remove
                </button>
              )}
            </div>
            {artError && <p className="warning">{artError}</p>}
          </div>
          <label className="field field-status">
            <span>Change status</span>
            <select value={run.status} onChange={(e) => onChange({ ...run, status: e.target.value as RunStatus })}>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </label>
          {characters.length > 0 && (
            <label className="field field-status">
              <span>Playing as</span>
              <select
                value={run.playingAs ?? ""}
                onChange={(e) => onChange({ ...run, playingAs: e.target.value || undefined })}
              >
                {!run.playingAs && <option value="">Not set</option>}
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </header>
        <RunSyncBar run={run} onChange={onChange} onReview={setSyncing} />
        <div className="run-delete">
          {confirmingDelete ? (
            <span className="run-delete-confirm" role="alert">
              Delete “{run.name}” and everything logged in it? This can't be undone.
              <button className="button-small button-small-danger" onClick={onDelete}>
                Delete run
              </button>
              <button className="button-small" onClick={() => setConfirmingDelete(false)}>
                Keep it
              </button>
            </span>
          ) : (
            <button className="button-link run-delete-open" onClick={() => setConfirmingDelete(true)}>
              Delete run…
            </button>
          )}
        </div>

        <RunStats
          run={run}
          next={
            nextMilestone && {
              name: milestoneName(nextMilestone, run.playingAs),
              ace: aceLabel(teamFor(nextMilestone, starter, run.playingAs)),
              sprites: milestoneSprites(nextMilestone, run.playingAs),
            }
          }
          generation={generation}
          onChooseCompanion={(id) => onChange({ ...run, companionId: id })}
          onEvolve={(id, species) => setEncounters(evolve(run.encounters, id, species))}
          onDie={(id, death) => setEncounters(recordDeath(run.encounters, id, death))}
          onRevive={(id) => setEncounters(revive(run.encounters, id))}
        />

        {content}
        {popup}
        {syncing && (
          <SyncReview
            run={run}
            picked={syncing}
            generation={game?.generation}
            areas={encounterData && encounterData !== "loading" ? encounterData.areas : []}
            onApply={(synced) => {
              onChange(synced);
              closeSync();
            }}
            onClose={closeSync}
          />
        )}
      </div>
    </PokemonInfoProvider>
  );
}
