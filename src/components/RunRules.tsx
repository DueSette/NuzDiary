import { findOptionalRule, PRESETS } from "../data/rules";
import type { Run } from "../types";
import { RandomizerFields } from "./RandomizerFields";

interface RunRulesProps {
  run: Run;
  onChange: (run: Run) => void;
}

/**
 * The rules this run is played with: the preset's rules, optional ones, and personal ones; and
 * whether its game is randomized, which can be changed here later.
 */
export function RunRules({ run, onChange }: RunRulesProps) {
  // Missing on runs made before rule presets existed, which only have free-text notes.
  const ruleset = run.ruleset;

  const preset = ruleset && PRESETS[ruleset.preset];
  const optional = (ruleset?.optional ?? []).map(findOptionalRule).filter((rule) => rule !== undefined);

  const count = (preset?.rules.length ?? 0) + optional.length + (ruleset?.custom.length ?? 0);

  // <details> is the browser's own collapsible section: clicking <summary> opens and closes it.
  return (
    <details className="run-rules-card">
      <summary>
        <span className="section-title">Rules{preset && ` · ${preset.name}`}</span>
        {count > 0 && <span className="rules-count">{count} rules</span>}
        {run.randomized && <span className="rules-count">Randomized</span>}
      </summary>
      <div className="rule-chips">
        {preset?.rules.map((rule) => (
          <span key={rule.id} className="rule-chip" title={rule.description}>
            {rule.name}
          </span>
        ))}
        {optional.map((rule) => (
          <span key={rule.id} className="rule-chip rule-chip-optional" title={rule.description}>
            {rule.name}
          </span>
        ))}
        {ruleset?.custom.map((rule, index) => (
          <span key={index} className="rule-chip rule-chip-custom" title="Personal rule">
            {rule}
          </span>
        ))}
      </div>
      {run.rules && <p className="run-rules">{run.rules}</p>}
      <RandomizerFields value={run.randomized} onChange={(randomized) => onChange({ ...run, randomized })} />
    </details>
  );
}
