export function morningReport(checkpointState, now = new Date()) {
  const done = Object.entries(checkpointState.done);
  const lines = [
    `# Morning report ${now.toISOString().slice(0, 10)}`,
    "",
    `Runs: ${checkpointState.runs}. Tasks finished: ${done.length}.`,
    "",
  ];
  for (const [id, entry] of done) {
    lines.push(`- ${id} at ${entry.at}: ${entry.result}`);
  }
  if (done.length === 0) lines.push("- No tasks finished yet.");
  return lines.join("\n") + "\n";
}
