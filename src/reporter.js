// Morning report: the one artefact a human reads after the night run.
// It must say, without opening the raw log, what was accepted, what
// rolled back and why, what still needs a human or Tirion, and whether
// the run actually spanned the required unattended window.
function classify(result) {
  if (result.startsWith("accepted")) return "accepted";
  if (result.startsWith("rolled back")) return "rolledBack";
  if (result.startsWith("handed to Tirion")) return "handedToTirion";
  return "other";
}

export function morningReport(checkpointState, now = new Date()) {
  const done = Object.entries(checkpointState.done).sort((a, b) =>
    a[1].at.localeCompare(b[1].at),
  );
  const counts = { accepted: 0, rolledBack: 0, handedToTirion: 0, other: 0 };
  for (const [, entry] of done) counts[classify(entry.result)] += 1;

  const lines = [
    `# Morning report ${now.toISOString().slice(0, 10)}`,
    "",
    `Runs: ${checkpointState.runs}. Tasks finished: ${done.length}.`,
    `Accepted: ${counts.accepted}. Rolled back: ${counts.rolledBack}. ` +
      `Handed to Tirion: ${counts.handedToTirion}.`,
  ];
  if (checkpointState.startedAt && done.length > 0) {
    const spanHours =
      (Date.parse(done[done.length - 1][1].at) -
        Date.parse(checkpointState.startedAt)) /
      3600_000;
    lines.push(
      `Unattended span: ${checkpointState.startedAt} to ` +
        `${done[done.length - 1][1].at} (${spanHours.toFixed(2)} hours).`,
    );
  }
  lines.push("");
  for (const [id, entry] of done) {
    lines.push(`- ${id} at ${entry.at}: ${entry.result}`);
  }
  if (done.length === 0) lines.push("- No tasks finished yet.");
  lines.push("", "## Needs a human");
  if (counts.rolledBack > 0) {
    lines.push(
      `- ${counts.rolledBack} fix(es) rolled back by the gatekeeper; ` +
        "check the quality gate and test output before retrying.",
    );
  }
  if (counts.handedToTirion > 0) {
    lines.push(
      `- ${counts.handedToTirion} issue(s) handed to Tirion; review each ` +
        "fix and its proving test before merging.",
    );
  }
  if (counts.rolledBack === 0 && counts.handedToTirion === 0) {
    lines.push("- Nothing. The night crew finished clean.");
  }
  return lines.join("\n") + "\n";
}
