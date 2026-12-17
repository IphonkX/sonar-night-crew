// Scout ranks SonarQube issues by how safely an agent can fix them
// unattended. Only deterministic, test-covered fixes are auto-eligible.
const SAFE_RULES = new Map([
  ["javascript:S1116", "empty-statement"],
  ["javascript:S1066", "collapsible-if"],
  ["javascript:S1854", "dead-assignment"],
  ["javascript:S1481", "unused-variable"],
  ["javascript:S1128", "unused-import"],
]);
const SEVERITY = { BLOCKER: 5, CRITICAL: 4, MAJOR: 3, MINOR: 2, INFO: 1 };

export function rankIssues(issues) {
  return issues
    .map((issue) => ({
      ...issue,
      fixKind: SAFE_RULES.get(issue.rule) ?? null,
      score: (SEVERITY[issue.severity] ?? 0) * 10 + (SAFE_RULES.has(issue.rule) ? 5 : 0),
    }))
    .sort((a, b) => b.score - a.score);
}
export function autoEligible(ranked) {
  return ranked.filter((i) => i.fixKind !== null);
}
