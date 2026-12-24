import { own } from "../record.ts";
import { issueAt, type ParseIssue } from "./issues.ts";

const FORBIDDEN_FIELDS = ["slots", "visible", "on", "repeat", "watch", "state"];

type JsonObject = Record<string, unknown>;

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `$`로 시작하는 키는 값을 실행 중에 정하는 json-render 표현식이다. */
function findReservedKeys(
  value: unknown,
  path: readonly PropertyKey[],
  issues: ParseIssue[],
): void {
  if (typeof value !== "object" || value === null) return;
  for (const [key, child] of Object.entries(value)) {
    const childPath = [...path, key];
    if (key.startsWith("$") || key === "__proto__") {
      issues.push(issueAt(childPath, `${key} 키는 쓸 수 없습니다`));
    }
    findReservedKeys(child, childPath, issues);
  }
}

function findForbiddenFields(
  target: unknown,
  path: readonly PropertyKey[],
  issues: ParseIssue[],
): void {
  if (!isJsonObject(target)) return;
  for (const field of FORBIDDEN_FIELDS) {
    if (own(target, field) !== undefined) {
      issues.push(
        issueAt([...path, field], `json-render의 ${field}는 쓸 수 없습니다`),
      );
    }
  }
}

export function findForbidden(raw: unknown): ParseIssue[] {
  const issues: ParseIssue[] = [];
  findReservedKeys(raw, [], issues);
  const spec = isJsonObject(raw) ? raw.spec : undefined;
  findForbiddenFields(spec, ["spec"], issues);
  const elements = isJsonObject(spec) ? spec.elements : undefined;
  if (isJsonObject(elements)) {
    for (const [key, element] of Object.entries(elements)) {
      findForbiddenFields(element, ["spec", "elements", key], issues);
    }
  }
  return issues;
}
