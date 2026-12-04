import { findOptionalRule, PRESETS } from "../data/rules";
import type { Run } from "../types";

interface RunRulesProps {
  run: Run;
}

/** The rules this run is played with: the preset's rules, optional ones, and personal ones. */
export function RunRules({ run }: RunRulesProps) {
  const ruleset = run.ruleset;
  // Runs made before rule presets existed only have free-text notes.
  if (!ruleset && !run.rules) return null;

  const preset = ruleset && PRESETS[ruleset.preset];
  const optional = (ruleset?.optional ?? []).map(findOptionalRule).filter((rule) => rule !== undefined);

  return (
    <section className="run-rules-card">
      <h3 className="section-title">Rules{preset && ` · ${preset.name}`}</h3>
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
    </section>
  );
}
