import { rankIssues, autoEligible } from "./scout.js";
import { applySafeFix } from "./fixer.js";
import { decide } from "./gatekeeper.js";

// One unattended pass. Idempotent task ids come from the issue key, so
// resuming after a crash skips everything already in the checkpoint.
// Every outcome is written to the event log before the next task, so
// the log and the checkpoint never disagree about finished work.
export function runPass({ issues, sources, checkpoint, verify, log }) {
  const ranked = autoEligible(rankIssues(issues));
  log?.event("pass-start", { issues: issues.length, eligible: ranked.length });
  const outcomes = [];
  for (const issue of ranked) {
    const id = `fix:${issue.key}`;
    if (checkpoint.isDone(id)) {
      log?.event("task-skip", { id, reason: "already in checkpoint" });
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
    log?.event("task-done", { id, result });
    outcomes.push({ id, result });
  }
  log?.event("pass-end", { outcomes: outcomes.length });
  return outcomes;
}
