import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Checkpoint } from "./checkpoint.js";
import { runPass } from "./crew.js";
import { EventLog } from "./log.js";
import { morningReport } from "./reporter.js";
import { preflight, renderPreflight } from "./preflight.js";
import { sleepUntilNextPass } from "./schedule.js";
import { fetchIssues, fetchQualityGate } from "./sonar.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PROJECT_KEY = process.env.SONAR_PROJECT_KEY ?? "IphonkX_sonar-night-crew";
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};

function testsPass() {
  const run = spawnSync(process.execPath, ["--test"], { cwd: root, encoding: "utf8" });
  return run.status === 0;
}

async function realPass({ apply }) {
  const checkpoint = new Checkpoint(join(root, "runs/checkpoint.json"));
  const log = new EventLog(join(root, "runs/events.jsonl"));
  const run = checkpoint.begin();
  log.event("run-start", { run, mode: apply ? "apply" : "dry-run", projectKey: PROJECT_KEY });
  const [issues, qualityGate] = await Promise.all([
    fetchIssues(PROJECT_KEY),
    fetchQualityGate(PROJECT_KEY),
  ]);
  const sources = {};
  for (const issue of issues) {
    const rel = issue.component.replace(`${PROJECT_KEY}:`, "");
    const path = join(root, rel);
    if (existsSync(path)) sources[issue.component] = readFileSync(path, "utf8");
  }
  const passed = testsPass();
  log.event("verify", { testsPassed: passed, qualityGate });
  const before = { ...sources };
  const outcomes = runPass({
    issues,
    sources,
    checkpoint,
    log,
    verify: () => ({ testsPassed: passed, qualityGate }),
  });
  if (apply) {
    const written = [];
    for (const [component, source] of Object.entries(sources)) {
      if (source !== before[component]) {
        const rel = component.replace(`${PROJECT_KEY}:`, "");
        writeFileSync(join(root, rel), source);
        written.push(component);
        log.event("file-written", { component });
      }
    }
    // The gatekeeper decision above uses the pre-fix test run, so
    // prove the written tree still passes. On failure restore every
    // original file, never leave a broken fix on disk overnight.
    if (written.length > 0) {
      const afterPassed = testsPass();
      log.event("verify-after-write", { testsPassed: afterPassed, files: written.length });
      if (!afterPassed) {
        for (const component of written) {
          const rel = component.replace(`${PROJECT_KEY}:`, "");
          writeFileSync(join(root, rel), before[component]);
          log.event("rollback", { component, reason: "tests failed after write" });
        }
        console.error("tests failed after write, all fixes rolled back");
      }
    }
  }
  log.event("run-end", { run, outcomes: outcomes.length });
  console.log(`run ${run}: ${issues.length} issues, gate ${qualityGate}, tests ${passed ? "pass" : "fail"}, ${outcomes.length} outcomes (${apply ? "apply" : "dry-run"})`);
}

// Labelled sample pass for the demo video: same code path as a real
// pass, sample issues, separate checkpoint and log. Never mixed into
// the real unattended run log.
function demoPass() {
  const checkpoint = new Checkpoint(join(root, "runs/demo-checkpoint.json"));
  const log = new EventLog(join(root, "runs/demo-events.jsonl"));
  checkpoint.begin();
  log.event("run-start", { mode: "demo-sample" });
  const issues = [
    { key: "sample-1", rule: "javascript:S1116", severity: "MAJOR", component: "src/sample.js", line: 2, message: "Remove this empty statement." },
    { key: "sample-2", rule: "javascript:S1481", severity: "MINOR", component: "src/sample.js", line: 3, message: "Remove the unused variable." },
  ];
  const sources = { "src/sample.js": "go();\n;\nconst unused = 1;\n" };
  const outcomes = runPass({
    issues,
    sources,
    checkpoint,
    log,
    verify: () => ({ testsPassed: true, qualityGate: "OK" }),
  });
  log.event("run-end", { mode: "demo-sample", outcomes: outcomes.length });
  for (const outcome of outcomes) console.log(outcome.skipped ? `${outcome.id} skipped (checkpoint)` : `${outcome.id} ${outcome.result}`);
  console.log(morningReport(checkpoint.state));
}

const command = args[0] ?? "once";
if (command === "preflight") {
  const result = preflight({ root });
  process.stdout.write(renderPreflight(result));
  if (!result.ready) process.exitCode = 1;
} else if (command === "report") {
  const checkpoint = new Checkpoint(join(root, "runs/checkpoint.json"));
  process.stdout.write(morningReport(checkpoint.state));
} else if (command === "demo") {
  demoPass();
} else if (command === "loop") {
  const hours = Number(flag("hours", "6"));
  const intervalMin = Number(flag("interval-min", "30"));
  const apply = args.includes("--apply");
  const startMs = Date.now();
  console.log(`unattended loop: ${hours}h, pass every ${intervalMin} min, ${apply ? "apply" : "dry-run"}. Ctrl-C or pull the plug; restart resumes from checkpoint.`);
  for (;;) {
    try {
      await realPass({ apply });
    } catch (error) {
      const log = new EventLog(join(root, "runs/events.jsonl"));
      log.event("pass-error", { message: error.message });
      console.error(`pass failed, will retry next interval: ${error.message}`);
    }
    // Sleep to the next scheduled pass, including a final pass at the
    // deadline, so the log spans the full requested hours.
    const sleepMs = sleepUntilNextPass(Date.now(), startMs, hours, intervalMin);
    if (sleepMs === null) break;
    await new Promise((resolve) => setTimeout(resolve, sleepMs));
  }
  const log = new EventLog(join(root, "runs/events.jsonl"));
  log.event("loop-end", { hours, intervalMin });
} else {
  await realPass({ apply: args.includes("--apply") });
}
