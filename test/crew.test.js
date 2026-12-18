import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Checkpoint } from "../src/checkpoint.js";
import { rankIssues, autoEligible } from "../src/scout.js";
import { applySafeFix } from "../src/fixer.js";
import { decide } from "../src/gatekeeper.js";
import { runPass } from "../src/crew.js";
import { morningReport } from "../src/reporter.js";

test("scout ranks severe safe fixes first", () => {
  const ranked = rankIssues([
    { key: "a", rule: "javascript:S9999", severity: "MINOR", component: "x.js" },
    { key: "b", rule: "javascript:S1116", severity: "MAJOR", component: "y.js" },
  ]);
  assert.equal(ranked[0].key, "b");
  assert.equal(autoEligible(ranked).length, 1);
});
test("safe fixes are deterministic", () => {
  assert.equal(applySafeFix("empty-statement", "a();\n;\nb();\n").source, "a();\n\nb();\n");
  assert.equal(applySafeFix("final-newline", "x").source, "x\n");
  assert.throws(() => applySafeFix("unknown", "x"));
});
test("gatekeeper requires tests and green gate", () => {
  assert.equal(decide({ testsPassed: true, qualityGate: "OK" }).accept, true);
  assert.equal(decide({ testsPassed: false, qualityGate: "OK" }).accept, false);
  assert.equal(decide({ testsPassed: true, qualityGate: "ERROR" }).accept, false);
});
test("pass is idempotent across a crash restart", () => {
  const path = join(mkdtempSync(join(tmpdir(), "crew-")), "checkpoint.json");
  const issues = [{ key: "i1", rule: "javascript:S1116", severity: "MAJOR", component: "a.js" }];
  const sources = { "a.js": "go();\n;\n" };
  const verify = () => ({ testsPassed: true, qualityGate: "OK" });
  const first = runPass({ issues, sources, checkpoint: new Checkpoint(path), verify });
  assert.match(first[0].result, /accepted/);
  const resumed = runPass({ issues, sources, checkpoint: new Checkpoint(path), verify });
  assert.equal(resumed[0].skipped, true);
  assert.match(morningReport(new Checkpoint(path).state), /Tasks finished: 1/);
});

import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { EventLog } from "../src/log.js";
import { fetchIssues, fetchQualityGate } from "../src/sonar.js";
import { renderHandoff } from "../src/handoff.js";

test("event log is append-only JSONL with timestamps", () => {
  const path = join(mkdtempSync(join(tmpdir(), "crew-")), "events.jsonl");
  const log = new EventLog(path);
  log.event("run-start", { run: 1 });
  log.event("task-done", { id: "fix:x" });
  const lines = readFileSync(path, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(lines.length, 2);
  assert.equal(lines[0].type, "run-start");
  assert.ok(lines[1].at.endsWith("Z"));
});

test("corrupt checkpoint is preserved, not silently discarded", () => {
  const path = join(mkdtempSync(join(tmpdir(), "crew-")), "checkpoint.json");
  writeFileSync(path, "{torn");
  const checkpoint = new Checkpoint(path);
  assert.equal(checkpoint.state.runs, 0);
  checkpoint.begin();
  assert.equal(new Checkpoint(path).state.runs, 1);
});

test("sonar client maps public API responses", async () => {
  const fake = async (url) => ({
    ok: true,
    json: async () => url.includes("issues")
      ? { issues: [{ key: "k1", rule: "javascript:S1116", severity: "MAJOR", component: "P:src/a.js", line: 4, message: "m" }] }
      : { projectStatus: { status: "OK" } },
  });
  const issues = await fetchIssues("P", fake);
  assert.equal(issues[0].component, "P:src/a.js");
  assert.equal(await fetchQualityGate("P", fake), "OK");
  await assert.rejects(() => fetchIssues("P", async () => ({ ok: false, status: 404 })));
});

test("tirion handoff renders every placeholder", () => {
  const out = renderHandoff("{{rule}} {{component}}:{{line}} {{message}}", {
    rule: "javascript:S1481", component: "src/a.js", line: 3, message: "unused",
  });
  assert.equal(out, "javascript:S1481 src/a.js:3 unused");
});

import { passTimes, sleepUntilNextPass } from "../src/schedule.js";

test("loop schedule spans the full 6 hours including a deadline pass", () => {
  const start = Date.parse("2026-12-20T00:00:00Z");
  const times = passTimes(start, 6, 30);
  assert.equal(times.length, 13);
  assert.equal(times[0], start);
  assert.equal(times[times.length - 1] - start, 6 * 3600_000);
  assert.equal(sleepUntilNextPass(start + 5.5 * 3600_000 + 1, start, 6, 30), 30 * 60_000 - 1);
  assert.equal(sleepUntilNextPass(start + 6 * 3600_000, start, 6, 30), null);
});

test("morning report summarises outcomes and unattended span", () => {
  const report = morningReport({
    runs: 13,
    startedAt: "2026-12-20T00:00:00.000Z",
    done: {
      "fix:a": { at: "2026-12-20T00:01:00.000Z", result: "accepted empty-statement on src/a.js" },
      "fix:b": { at: "2026-12-20T03:00:00.000Z", result: "rolled back unused-variable on src/b.js: quality gate ERROR" },
      "fix:c": { at: "2026-12-20T06:00:00.000Z", result: "handed to Tirion: javascript:S1481 on src/c.js (no safe fix)" },
    },
  });
  assert.match(report, /Accepted: 1\. Rolled back: 1\. Handed to Tirion: 1\./);
  assert.match(report, /\(6\.00 hours\)/);
  assert.match(report, /Needs a human/);
});

import { preflight, renderPreflight } from "../src/preflight.js";

test("preflight reports presence only, never a secret value", () => {
  const root = mkdtempSync(join(tmpdir(), "crew-pre-"));
  const missing = preflight({ root, env: {}, nodeVersion: "22.18.0" });
  assert.equal(missing.ready, false);
  assert.match(renderPreflight(missing), /MISS gemini-key/);
  const secret = "should-never-appear";
  const present = preflight({ root, env: { GEMINI_API_KEY: secret }, nodeVersion: "22.18.0" });
  assert.ok(!renderPreflight(present).includes(secret));
  assert.match(renderPreflight(present), /OK   gemini-key/);
});
