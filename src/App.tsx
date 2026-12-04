import { useState } from "react";
import { NewRunForm } from "./components/NewRunForm";
import { RunDetail } from "./components/RunDetail";
import { RunList } from "./components/RunList";
import type { Run } from "./types";
import "./App.css";

function App() {
  // All runs live here for now, in memory only: they disappear when the app restarts.
  // Saving to disk comes in a later step.
  const [runs, setRuns] = useState<Run[]>([]);
  const [isCreating, setIsCreating] = useState(false);
  // Which run is open. `null` means we're on the list screen.
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const selectedRun = runs.find((run) => run.id === selectedRunId);

  function handleCreate(run: Run) {
    // State is never changed in place: build a new array with the new run first.
    setRuns((previous) => [run, ...previous]);
    setIsCreating(false);
    setSelectedRunId(run.id); // open the new run straight away
  }

  function handleRunChange(updated: Run) {
    // Replace the run with the same id, keep every other run as it is.
    setRuns((previous) => previous.map((run) => (run.id === updated.id ? updated : run)));
  }

  // Run screen
  if (selectedRun) {
    return (
      <main className="app">
        <RunDetail run={selectedRun} onChange={handleRunChange} onBack={() => setSelectedRunId(null)} />
      </main>
    );
  }

  // List screen
  return (
    <main className="app">
      <header className="app-header">
        <h1>NuzDiary</h1>
        {!isCreating && (
          <button className="button-primary" onClick={() => setIsCreating(true)}>
            New run
          </button>
        )}
      </header>

      {isCreating && <NewRunForm onCreate={handleCreate} onCancel={() => setIsCreating(false)} />}

      <section>
        <h2>Runs</h2>
        <RunList runs={runs} onSelect={setSelectedRunId} />
      </section>
    </main>
  );
}

export default App;
