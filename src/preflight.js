// Preflight for the unattended night run. Reports readiness without
// ever printing a secret value: credential checks are presence-only
// booleans, so the output is safe to paste into the submission form,
// the demo video, or a morning report.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function preflight({ root, env = process.env, nodeVersion = process.versions.node }) {
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok, detail });

  const [major, minor] = nodeVersion.split(".").map(Number);
  add("node", major > 22 || (major === 22 && minor >= 18), `node ${nodeVersion}, need >=22.18`);

  const propsPath = join(root, "sonar-project.properties");
  const props = existsSync(propsPath) ? readFileSync(propsPath, "utf8") : "";
  const projectKey = props.match(/^sonar\.projectKey=(.+)$/m)?.[1]?.trim() ?? null;
  add("sonar-project", Boolean(projectKey), projectKey ? `projectKey ${projectKey}` : "sonar.projectKey missing");

  const omegaPath = join(root, "omega/night-crew.json");
  let omegaModel = null;
  try {
    omegaModel = JSON.parse(readFileSync(omegaPath, "utf8")).model ?? null;
  } catch {
    omegaModel = null;
  }
  add("omega-spec", Boolean(omegaModel), omegaModel ? `model ${omegaModel}` : "omega/night-crew.json unreadable or model missing");

  add("tirion-prompt", existsSync(join(root, "tirion/fix-prompt.md")), "tirion/fix-prompt.md");

  // Presence only. The value is never read into the report.
  const keyPresent = Boolean(env.GEMINI_API_KEY || env.GOOGLE_API_KEY);
  add("gemini-key", keyPresent, keyPresent ? "present in environment (value not shown)" : "not set, set it yourself outside chat before the real run");

  add("runs-dir", existsSync(join(root, "runs")), "runs/ checkpoint and event log directory");

  return { ready: checks.every((c) => c.ok), checks };
}

export function renderPreflight(result) {
  const lines = result.checks.map((c) => `${c.ok ? "OK  " : "MISS"} ${c.name}: ${c.detail}`);
  lines.push(result.ready ? "READY for the unattended run" : "NOT READY, fix the MISS lines above first");
  return lines.join("\n") + "\n";
}
