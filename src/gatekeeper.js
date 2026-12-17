// Gatekeeper is the trust boundary: a fix is accepted only when the
// test suite passes AND the SonarQube quality gate is green. Either
// failing rolls the change back and records why.
export function decide({ testsPassed, qualityGate }) {
  if (!testsPassed) return { accept: false, reason: "tests failed" };
  if (qualityGate !== "OK") return { accept: false, reason: `quality gate ${qualityGate}` };
  return { accept: true, reason: "tests and quality gate green" };
}
export async function fetchQualityGate(projectKey, fetchImpl = fetch) {
  const url = `https://sonarcloud.io/api/qualitygates/project_status?projectKey=${encodeURIComponent(projectKey)}`;
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`SonarQube Cloud ${res.status}`);
  const body = await res.json();
  return body.projectStatus.status;
}
