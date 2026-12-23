import { useEffect, useMemo, useState } from "react";
import { loadEncounterData, speciesUpTo, type EncounterData } from "../data/encounterData";
import { findGame, savesReadable } from "../data/games";
import { findHack } from "../data/hacks";
import { charactersFor } from "../data/characters";
import { dupesIn } from "../data/evolutions";
import { randomizedAreas, randomizedIn, randomizedMilestones } from "../data/randomizer";
import {
  aceLabel,
  levelsOf,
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
import { caughtKey, defeatedKey, markJustHappened } from "../celebrations";
import { Backdrop } from "./Backdrop";
import { EncounterForm } from "./EncounterForm";
import { EncounterTable } from "./EncounterTable";
import { exportRun } from "../runExport";
import { GameBadge } from "./GameBadge";
import { Modal } from "./Modal";
import { ThemeMenu } from "./ThemeMenu";
import { PageHeader } from "./PageHeader";
import { evolve, recordDeath, revive } from "../party";
import { PokemonInfoProvider, type Catching } from "./PokemonInfo";
import { RunRules } from "./RunRules";
import { Roadmap } from "./Roadmap";
import { RunDock } from "./RunDock";
import { HatchSpotsButton } from "./HatchSpots";
import { RunMilestones } from "./RunMilestones";
import { RunStats } from "./RunStats";
import { TeamView } from "./TeamView";
import { RunSyncBar } from "./RunSyncBar";
import { CalcProvider } from "./CalcButton";
import { rememberSave } from "../inclementCalc";
import { SyncReview } from "./SyncReview";
import { StatusBadge } from "./StatusBadge";
import { TransferBurst, type Transfer } from "./TransferBurst";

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
type View = "overview" | "new-encounter" | "team";

/** The screen for a single run: progress at the top, then encounters, the encounter form or the box. */
export function RunDetail({ run, onChange, onBack, onDelete }: RunDetailProps) {
  // How the last export went
  const [exported, setExported] = useState<{ ok: boolean; message: string } | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // A save being reviewed: one picked on the New Run page opens straight away
  const [syncing, setSyncing] = useState<PickedSave | null>(() => pendingSync(run.id) ?? null);
  // Pokémon a sync just added, flying from the sync bar to where they now show
  const [transfer, setTransfer] = useState<Transfer[] | null>(null);
  // The bottom bar's slot for the sync button (RunDock), once it's on the page
  const [dock, setDock] = useState<HTMLElement | null>(null);
  const game = findGame(run.gameId);
  const [view, setView] = useState<View>("overview");
  // The area to start the New Encounter page on, when opened from the roadmap.
  const [logAreaId, setLogAreaId] = useState<string | undefined>();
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
  // In a randomized run, also without the teams that were randomized.
  const randomized = useMemo(() => randomizedIn(run), [run.randomized]); // eslint-disable-line react-hooks/exhaustive-deps
  const milestones = useMemo(
    () => milestoneData && randomizedMilestones(milestonesFor(milestoneData.milestones, run.playingAs), randomized),
    [milestoneData, run.playingAs, randomized],
  );
  // The areas as the player finds them. Sync and hatching spots use the original ones: where a
  // place is and whether it has encounters doesn't change.
  const shownData = useMemo(
    () => (encounterData && encounterData !== "loading" ? { ...encounterData, areas: randomizedAreas(encounterData.areas, randomized) } : null),
    [encounterData, randomized],
  );
  const owned = dupesIn(run.encounters, randomized.has("evolutions"));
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
  // A random starter's type says nothing about which rival team it is
  const starter = randomized.has("starters") ? undefined : starterType(run.encounters, run.hackId);
  const nextMilestone = milestones?.find((m) => !defeated.includes(m.id));
  function toggleMilestone(id: string) {
    const isDefeated = defeated.includes(id);
    const nowDefeated = isDefeated ? defeated.filter((d) => d !== id) : [...defeated, id];
    if (!isDefeated) markJustHappened(defeatedKey(id));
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

  function closeSync() {
    clearPendingSync(run.id);
    setSyncing(null);
  }

  function setEncounters(encounters: Encounter[]) {
    // New catches (logged, synced or "Caught it!") get a short animation where they show up
    const before = new Set(run.encounters.filter((e) => e.outcome === "caught").map((e) => e.id));
    for (const e of encounters) if (e.outcome === "caught" && !before.has(e.id)) markJustHappened(caughtKey(e.id));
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
            data={shownData}
            speciesOptions={speciesUpTo(generation)}
            existing={run.encounters}
            owned={owned}
            onAdd={addEncounter}
            onCancel={() => setView("overview")}
            initialAreaId={logAreaId}
          />
        )}
      </Modal>
    );
  }

  if (view === "team") {
    popup = (
      <Modal title="Team" {...backToOverview}>
        <TeamView encounters={run.encounters} generation={generation ?? 7} datasetId={datasetId} onChange={setEncounters} />
      </Modal>
    );
  }

  const caughtCount = run.encounters.filter((e) => e.outcome === "caught").length;
  const content = (
    <>
      <RunRules run={run} onChange={onChange} />
      <button className="button-primary new-encounter-button" onClick={() => logEncounter()}>
        + New encounter
      </button>
      {shownData ? (
        // The game in story order: areas with their encounters, and the battles between them.
        <Roadmap
          datasetId={datasetId}
          areas={shownData.areas}
          randomized={randomized}
          owned={owned}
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
          evolvesToAny={randomized.has("evolutions")}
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
    <PokemonInfoProvider datasetId={datasetId} trainerStats={milestoneData?.trainerStats ?? null} randomized={randomized} catching={catching}>
    <CalcProvider run={run}>
      <div className="run-detail">
        <Backdrop game={game} hack={hack} />

        <PageHeader title="Run Overview" backLabel="Runs" onBack={onBack}>
          <ThemeMenu />
        </PageHeader>

        <header className={`run-detail-header run-header-${run.status}`}>
          {game && <GameBadge game={game} hack={hack} randomized={!!run.randomized} />}
          <div className="run-info">
            <StatusBadge status={run.status} size="large" />
            <h2>{run.name}</h2>
            <p className="run-meta">
              Pokémon {runGameLabel(run)}
              {difficultySuffix(run)} · started {formatDate(run.startedOn)}
            </p>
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
        {savesReadable(run.gameId, run.hackId) && (
          <RunSyncBar
            run={run}
            dock={dock}
            onChange={onChange}
            onReview={(picked) => {
              rememberSave(run.id, picked.save);
              setSyncing(picked);
            }}
          />
        )}
        <div className="run-delete">
          {exported && (
            <span className={exported.ok ? "run-exported" : "run-exported run-export-failed"} role="status">
              {exported.message}
            </span>
          )}
          {!confirmingDelete && (
            <button
              className="button-link"
              title="Save this run as a file, to import it on another device"
              onClick={() =>
                exportRun(run).then(
                  (saved) => setExported(saved ? { ok: true, message: "Exported. Use “Import” on the other device." } : null),
                  (e) => setExported({ ok: false, message: `Couldn't export the run: ${e instanceof Error ? e.message : e}` }),
                )
              }
            >
              Export run
            </button>
          )}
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
              ace: aceLabel(levelsOf(nextMilestone, teamFor(nextMilestone, starter, run.playingAs))),
              sprites: milestoneSprites(nextMilestone, run.playingAs),
            }
          }
          generation={generation}
          onChooseCompanion={(id) => onChange({ ...run, companionId: id })}
          onEvolve={(id, species) => setEncounters(evolve(run.encounters, id, species))}
          onDie={(id, death) => setEncounters(recordDeath(run.encounters, id, death))}
          onRevive={(id) => setEncounters(revive(run.encounters, id))}
        />
        <RunDock ref={setDock}>
          <button className="run-dock-button" data-transfer-fallback onClick={() => setView("team")} title="Your party and box, and their type matchups">
            <span aria-hidden>◓</span> Team
          </button>
          {encounterData && encounterData !== "loading" && (
            <HatchSpotsButton
              baseGameId={hack?.baseGameId ?? run.gameId}
              hackId={hack?.id}
              areas={encounterData.areas}
              encounters={run.encounters}
              speciesOptions={speciesUpTo(generation)}
              onHatch={(spot, species, nickname) =>
                setEncounters([
                  ...run.encounters,
                  { id: crypto.randomUUID(), location: spot, species, ...(nickname && { nickname }), outcome: "caught", status: "box" },
                ])
              }
              onRename={(id, nickname) =>
                setEncounters(run.encounters.map((e) => (e.id === id ? { ...e, nickname: nickname || undefined } : e)))
              }
              onRemoveHatch={(id) => setEncounters(run.encounters.filter((e) => e.id !== id))}
            />
          )}
        </RunDock>

        {content}
        {popup}
        {syncing && (
          <SyncReview
            run={run}
            picked={syncing}
            generation={game?.generation}
            hack={hack}
            areas={encounterData && encounterData !== "loading" ? encounterData.areas : []}
            milestones={milestones}
            onApply={(synced) => {
              const before = new Set(run.encounters.map((e) => e.id));
              const added = synced.encounters.filter((e) => e.outcome === "caught" && !before.has(e.id));
              onChange(synced);
              closeSync();
              if (added.length) setTransfer(added.map((e) => ({ id: e.id, species: e.species })));
            }}
            onClose={closeSync}
          />
        )}
        {transfer && <TransferBurst key={transfer[0].id} mons={transfer} onDone={() => setTransfer(null)} />}
      </div>
    </CalcProvider>
    </PokemonInfoProvider>
  );
}
