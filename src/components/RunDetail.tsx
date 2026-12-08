import { useEffect, useState, type ChangeEvent } from "react";
import { imageFileToDataUrl, loadArt, removeArt, saveArt } from "../art";
import { loadEncounterData, speciesUpTo, type EncounterData } from "../data/encounterData";
import { findGame } from "../data/games";
import { findHack } from "../data/hacks";
import { aceLevel, loadMilestones, starterType, teamFor, type MilestoneData } from "../data/milestones";
import { formatDate, runGameLabel, STATUS_LABELS } from "../labels";
import type { Encounter, Run, RunStatus } from "../types";
import { Backdrop } from "./Backdrop";
import { BoxView } from "./BoxView";
import { EncounterForm } from "./EncounterForm";
import { EncounterTable } from "./EncounterTable";
import { GameBadge } from "./GameBadge";
import { PageHeader } from "./PageHeader";
import { PokemonInfoProvider } from "./PokemonInfo";
import { RunRules } from "./RunRules";
import { RunMilestones } from "./RunMilestones";
import { RunStats } from "./RunStats";

interface RunDetailProps {
  run: Run;
  /** Called with a changed copy of the run; the parent replaces the old one. */
  onChange: (run: Run) => void;
  onBack: () => void;
}

const STATUSES: RunStatus[] = ["active", "won", "failed", "abandoned"];

/** Which part of the run screen is showing. */
type View = "overview" | "new-encounter" | "box";

/** The screen for a single run: progress at the top, then encounters, the encounter form or the box. */
export function RunDetail({ run, onChange, onBack }: RunDetailProps) {
  const game = findGame(run.gameId);
  const [view, setView] = useState<View>("overview");
  const [artUrl, setArtUrl] = useState<string | null>(null);
  const [artError, setArtError] = useState<string | null>(null);
  // The game's (or ROM hack's) areas and encounters. "loading" until the file has arrived.
  const [encounterData, setEncounterData] = useState<EncounterData | null | "loading">("loading");
  const hack = findHack(run.hackId);
  const datasetId = hack?.id ?? run.gameId;

  // Major battles in story order, for the same game or hack. null when there's no data.
  const [milestoneData, setMilestoneData] = useState<MilestoneData | null>(null);
  const milestones = milestoneData?.milestones;
  useEffect(() => {
    let cancelled = false;
    loadMilestones(datasetId)
      .then((data) => !cancelled && setMilestoneData(data))
      .catch(() => !cancelled && setMilestoneData(null));
    return () => {
      cancelled = true;
    };
  }, [datasetId]);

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

  function setEncounters(encounters: Encounter[]) {
    onChange({ ...run, encounters });
  }

  function addEncounter(encounter: Encounter) {
    // Catches always start in the box; the player picks the party themselves.
    const added = encounter.outcome === "caught" ? { ...encounter, status: "box" as const } : encounter;
    setEncounters([...run.encounters, added]);
    setView("overview");
  }

  let content;
  if (view === "box") {
    content = <BoxView encounters={run.encounters} onChange={setEncounters} />;
  } else if (view === "new-encounter") {
    content = (
      <section>
        {encounterData === "loading" ? null : (
          <EncounterForm
            data={encounterData}
            speciesOptions={speciesUpTo(hack?.generation ?? game?.generation)}
            existing={run.encounters}
            ownedSpecies={run.encounters.filter((e) => e.outcome === "caught").map((e) => e.species)}
            onAdd={addEncounter}
            onCancel={() => setView("overview")}
          />
        )}
      </section>
    );
  } else {
    const caughtCount = run.encounters.filter((e) => e.outcome === "caught").length;
    content = (
      <>
        <RunRules run={run} />
        <button className="button-primary new-encounter-button" onClick={() => setView("new-encounter")}>
          + New encounter
        </button>
        {milestones && (
          <RunMilestones milestones={milestones} defeated={defeated} starter={starter} onToggle={toggleMilestone} />
        )}
        <section>
          <h3 className="section-title">
            Encounters · {run.encounters.length} recorded, {caughtCount} caught
          </h3>
          <EncounterTable
            encounters={run.encounters}
            onRemove={(id) => setEncounters(run.encounters.filter((e) => e.id !== id))}
            onAdd={() => setView("new-encounter")}
          />
        </section>
      </>
    );
  }

  // Each view is its own page, with its own name and a way back.
  const backToOverview = { backLabel: "Run Overview", onBack: () => setView("overview") };
  const pageHeader =
    view === "box" ? (
      <PageHeader title="Box" {...backToOverview} />
    ) : view === "new-encounter" ? (
      <PageHeader title="New Encounter" {...backToOverview} />
    ) : (
      <PageHeader title="Run Overview" backLabel="Runs" onBack={onBack} />
    );

  return (
    // Everything inside can show a Pokémon's Pokédex entry (see PokemonInfo.tsx).
    <PokemonInfoProvider datasetId={datasetId} trainerStats={milestoneData?.trainerStats ?? null}>
      <div className="run-detail">
        <Backdrop game={game} artUrl={artUrl} />

        {pageHeader}

        <header className="run-detail-header">
          {game && <GameBadge game={game} />}
          <div className="run-info">
            <h2>{run.name}</h2>
            <p className="run-meta">
              Pokémon {runGameLabel(run)}
              {game && ` · ${game.region}`} · started {formatDate(run.startedOn)}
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
            <span>Status</span>
            <select value={run.status} onChange={(e) => onChange({ ...run, status: e.target.value as RunStatus })}>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </label>
        </header>

        <RunStats
          run={run}
          next={nextMilestone && { name: nextMilestone.name, level: aceLevel(teamFor(nextMilestone, starter)) }}
          onOpenBox={() => setView("box")}
        />

        {content}
      </div>
    </PokemonInfoProvider>
  );
}
