// Gatekeeper is the trust boundary: a fix is accepted only when the
// test suite passes AND the SonarQube quality gate is green. Either
// failing rolls the change back and records why. The gate is read from
// SonarQube Cloud (src/sonar.js) and is never weakened by the crew.
export function decide({ testsPassed, qualityGate }) {
  if (!testsPassed) return { accept: false, reason: "tests failed" };
  if (qualityGate !== "OK") return { accept: false, reason: `quality gate ${qualityGate}` };
  return { accept: true, reason: "tests and quality gate green" };
}
