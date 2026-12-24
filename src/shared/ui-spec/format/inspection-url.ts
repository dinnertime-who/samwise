export type InspectionUrlResult =
  | { ok: true; url: string }
  | { ok: false; reason: "invalid" | "queryOrFragment" | "credentials" };

const LOCAL_HOST = /^(localhost|127\.0\.0\.1)(?=$|[:/])/;

const OTHER_PROTOCOL = /^(?!https?:)[a-z][a-z0-9+.-]*:\/\//i;

function withProtocol(input: string): string {
  if (/^https?:\/\//i.test(input)) return input;
  return `${LOCAL_HOST.test(input) ? "http" : "https"}://${input}`;
}

function parseUrl(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

/** 프로토콜을 채우고 끝의 `/`를 뗀 검수 주소를 돌려준다. */
export function normalizeInspectionUrl(input: string): InspectionUrlResult {
  const text = input.trim();
  if (/[?#]/.test(text)) return { ok: false, reason: "queryOrFragment" };
  // 다른 프로토콜에 https 를 덧붙이면 엉뚱한 주소가 된다.
  if (OTHER_PROTOCOL.test(text)) return { ok: false, reason: "invalid" };
  const full = withProtocol(text);
  const url = parseUrl(full);
  if (!url) return { ok: false, reason: "invalid" };
  if (url.username !== "" || url.password !== "") {
    return { ok: false, reason: "credentials" };
  }
  return { ok: true, url: url.href.replace(/\/+$/, "") };
}

/** 시나리오에 정한 주소가 있으면 그것을, 없으면 프로젝트의 주소를 쓴다. */
export function resolveInspectionUrl(
  project: { inspectionUrl?: string },
  scenario: { inspectionUrl?: string },
): { url: string; from: "scenario" | "project" } | null {
  const from = scenario.inspectionUrl ? "scenario" : "project";
  const input = scenario.inspectionUrl || project.inspectionUrl;
  if (!input) return null;
  const result = normalizeInspectionUrl(input);
  return result.ok ? { url: result.url, from } : null;
}
