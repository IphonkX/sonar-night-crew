// Read-only SonarQube Cloud client for public projects. No token is
// needed or stored: issues and the quality gate of a public project
// are readable anonymously, which keeps secrets out of the night run.
const BASE = "https://sonarcloud.io/api";

export async function fetchIssues(projectKey, fetchImpl = fetch) {
  const params = new URLSearchParams({
    componentKeys: projectKey,
    resolved: "false",
    ps: "100",
  });
  const res = await fetchImpl(`${BASE}/issues/search?${params}`);
  if (!res.ok) throw new Error(`SonarQube Cloud issues ${res.status}`);
  const body = await res.json();
  return (body.issues ?? []).map((issue) => ({
    key: issue.key,
    rule: issue.rule,
    severity: issue.severity,
    component: issue.component,
    line: issue.line ?? null,
    message: issue.message,
  }));
}

export async function fetchQualityGate(projectKey, fetchImpl = fetch) {
  const params = new URLSearchParams({ projectKey });
  const res = await fetchImpl(`${BASE}/qualitygates/project_status?${params}`);
  if (!res.ok) throw new Error(`SonarQube Cloud quality gate ${res.status}`);
  const body = await res.json();
  return body.projectStatus.status;
}
