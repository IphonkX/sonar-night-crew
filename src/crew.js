import { rankIssues, autoEligible } from "./scout.js";
import { applySafeFix } from "./fixer.js";
import { decide } from "./gatekeeper.js";

// One unattended pass. Idempotent task ids come from the issue key, so
// resuming after a crash skips everything already in the checkpoint.
export function runPass({ issues, sources, checkpoint, verify }) {
  const ranked = autoEligible(rankIssues(issues));
  const outcomes = [];
  for (const issue of ranked) {
    const id = `fix:${issue.key}`;
    if (checkpoint.isDone(id)) {
      outcomes.push({ id, skipped: true });
      continue;
    }
    const source = sources[issue.component] ?? "";
    let result;
    try {
      const fixed = applySafeFix(issue.fixKind, source);
      const verdict = decide(verify(issue, fixed));
      result = verdict.accept
        ? `accepted ${issue.fixKind} on ${issue.component}`
        : `rolled back ${issue.fixKind} on ${issue.component}: ${verdict.reason}`;
      if (verdict.accept) sources[issue.component] = fixed.source;
    } catch (error) {
      result = `handed to Tirion: ${issue.rule} on ${issue.component} (${error.message})`;
    }
    checkpoint.complete(id, result);
    outcomes.push({ id, result });
  }
  return outcomes;
}
