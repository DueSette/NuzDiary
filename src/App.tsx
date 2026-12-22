import { useEffect, useState } from "react";
import { Credits } from "./components/Credits";
import { NewRunForm } from "./components/NewRunForm";
import { ThemeMenu } from "./components/ThemeMenu";
import { PageHeader } from "./components/PageHeader";
import { RunDetail } from "./components/RunDetail";
import { RunHero } from "./components/RunHero";
import { byLastPlayed } from "./runOrder";
import { RunList } from "./components/RunList";
import { loadRuns, saveRuns } from "./storage";
import type { Run } from "./types";
import "./App.css";

type LoadState = "loading" | "ready" | "failed";

function App() {
  // All runs live here while the app runs; storage.ts saves them to disk and loads them back.
  const [runs, setRuns] = useState<Run[]>([]);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [showCredits, setShowCredits] = useState(false);
  // Which run is open. `null` means we're on the list screen.
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  // Kept here rather than in RunList, so it survives opening a run and coming back.
  const [gameFilter, setGameFilter] = useState<string | null>(null);

  // Load saved runs once, when the app first appears.
  // (useEffect runs code *after* rendering; the empty [] means "only once".)
  useEffect(() => {
    loadRuns()
      .then((saved) => {
        setRuns(saved);
        setLoadState("ready");
      })
      .catch((error) => {
        setErrorMessage(`Couldn't load your data: ${error}`);
        setLoadState("failed");
      });
  }, []);

  // Save whenever `runs` changes. Never before loading has finished: saving the
  // initial empty list would overwrite the real data. Also never after a failed load.
  useEffect(() => {
    if (loadState !== "ready") return;
    saveRuns(runs).catch((error) => setErrorMessage(`Couldn't save your changes: ${error}`));
  }, [runs, loadState]);

  const selectedRun = runs.find((run) => run.id === selectedRunId);

  const errorBanner = errorMessage && <p className="error-banner">{errorMessage}</p>;

  function handleCreate(run: Run) {
    // State is never changed in place: build a new array with the new run first.
    setRuns((previous) => [{ ...run, updatedAt: new Date().toISOString() }, ...previous]);
    setIsCreating(false);
    setSelectedRunId(run.id); // open the new run straight away
  }

  function handleRunChange(updated: Run) {
    // Replace the run with the same id, keep every other run as it is.
    const now = new Date().toISOString();
    const played = { ...updated, lastPlayedAt: now, updatedAt: now };
    setRuns((previous) => previous.map((run) => (run.id === updated.id ? played : run)));
  }

  /** Opens a run, which makes it the most recently played one */
  function openRun(id: string) {
    const now = new Date().toISOString();
    setRuns((previous) => previous.map((run) => (run.id === id ? { ...run, lastPlayedAt: now } : run)));
    setSelectedRunId(id);
  }

  if (loadState === "loading") {
    return <main className="app" />;
  }

  // Run pages (Run Overview, New Encounter, Box)
  if (selectedRun) {
    return (
      <main className="app">
        {errorBanner}
        <RunDetail
          run={selectedRun}
          onChange={handleRunChange}
          onBack={() => setSelectedRunId(null)}
          onDelete={() => {
            setRuns((previous) => previous.filter((run) => run.id !== selectedRun.id));
            setSelectedRunId(null);
          }}
        />
      </main>
    );
  }

  // New Run page
  if (isCreating) {
    return (
      <main className="app">
        <PageHeader title="New Run" backLabel="Runs" onBack={() => setIsCreating(false)} />
        {errorBanner}
        <NewRunForm onCreate={handleCreate} onCancel={() => setIsCreating(false)} />
      </main>
    );
  }

  // Runs page: the run in progress played most recently (or the latest of all) up top, everything else below.
  const byNewest = [...runs].sort(byLastPlayed);
  const featured = byNewest.find((run) => run.status === "active") ?? byNewest[0];
  const others = runs.filter((run) => run !== featured);
  return (
    <main className="app">
      <PageHeader title="Runs">
        {loadState === "ready" && (
          <button className="button-primary" onClick={() => setIsCreating(true)}>
            New run
          </button>
        )}
        <ThemeMenu />
      </PageHeader>
      {errorBanner}
      {featured ? (
        <>
          <RunHero run={featured} onOpen={() => openRun(featured.id)} />
          {others.length > 0 && <h3 className="section-title runs-heading">Other runs</h3>}
          <RunList runs={others} filter={gameFilter} onFilterChange={setGameFilter} onSelect={openRun} />
        </>
      ) : (
        loadState === "ready" && <p className="empty-state">No runs yet. Start your first Nuzlocke!</p>
      )}
      <footer className="app-footer">
        Unofficial fan project, not affiliated with Nintendo or The Pokémon Company. ·{" "}
        <button type="button" className="button-link" onClick={() => setShowCredits(true)}>
          Credits
        </button>
      </footer>
      {showCredits && <Credits onClose={() => setShowCredits(false)} />}
    </main>
  );
}

export default App;
