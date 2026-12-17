// Renders the Tirion handoff prompt for one issue from the template in
// tirion/fix-prompt.md. The crew never edits code outside its safe-fix
// catalogue itself; everything else becomes an explicit Tirion task.
export function renderHandoff(template, issue) {
  return template
    .replaceAll("{{rule}}", issue.rule)
    .replaceAll("{{component}}", issue.component)
    .replaceAll("{{line}}", String(issue.line ?? "?"))
    .replaceAll("{{message}}", issue.message ?? "");
}
