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
