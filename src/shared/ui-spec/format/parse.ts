import { z } from "zod";
import { catalog } from "./catalog.ts";
import {
  CURRENT_FORMAT_VERSION,
  type DocumentKind,
  type DocumentOfKind,
  documentSchemas,
} from "./documents.ts";
import type { Spec } from "./elements.ts";
import { findForbidden, isJsonObject } from "./forbidden.ts";
import { issueAt, type ParseIssue } from "./issues.ts";
import { MIGRATIONS, type MigrationTable, migrateDocument } from "./migrate.ts";
import { findTreeProblems } from "./tree-problems.ts";

export type ParseResult<K extends DocumentKind> =
  | { ok: true; document: DocumentOfKind<K> }
  | {
      ok: false;
      reason: "invalidJson" | "newerFormat" | "invalidDocument";
      issues: ParseIssue[];
    };

type ParseFailure = Extract<ParseResult<DocumentKind>, { ok: false }>;

const korean = z.locales.ko().localeError;

function failure(
  reason: ParseFailure["reason"],
  issues: ParseIssue[],
): ParseFailure {
  return { ok: false, reason, issues };
}

function invalid(path: PropertyKey[], message: string): ParseFailure {
  return failure("invalidDocument", [issueAt(path, message)]);
}

function readJson(text: string): { value: unknown } | null {
  try {
    return { value: JSON.parse(text) };
  } catch {
    return null;
  }
}

function upgrade(
  text: string,
  kind: DocumentKind,
  table: MigrationTable,
): { value: unknown } | ParseFailure {
  const json = readJson(text);
  if (!json) {
    return failure("invalidJson", [issueAt([], "JSON 형식이 아닙니다")]);
  }
  if (!isJsonObject(json.value)) return invalid([], "객체여야 합니다");
  const version = json.value.formatVersion;
  if (typeof version !== "number" || !Number.isInteger(version)) {
    return invalid(["formatVersion"], "형식 버전은 정수여야 합니다");
  }
  if (version > CURRENT_FORMAT_VERSION) {
    return failure("newerFormat", [
      issueAt(["formatVersion"], "이 앱보다 새 형식의 파일입니다"),
    ]);
  }
  const value = migrateDocument(json.value, {
    kind,
    table,
    target: CURRENT_FORMAT_VERSION,
  });
  return value
    ? { value }
    : invalid(["formatVersion"], "지원하지 않는 형식 버전입니다");
}

function findSpecProblems(spec: Spec): ParseIssue[] {
  const problems = findTreeProblems(spec);
  if (problems.length > 0) return problems;
  const result = catalog.validate(spec);
  return (result.error?.issues ?? []).map((issue) =>
    issueAt(["spec", ...issue.path], issue.message),
  );
}

export function parseWithMigrations<K extends DocumentKind>(
  kind: K,
  text: string,
  table: MigrationTable,
): ParseResult<K> {
  const raw = upgrade(text, kind, table);
  if ("ok" in raw) return raw;
  const forbidden = findForbidden(raw.value);
  if (forbidden.length > 0) return failure("invalidDocument", forbidden);
  const parsed = documentSchemas[kind].safeParse(raw.value, { error: korean });
  if (!parsed.success) {
    return failure(
      "invalidDocument",
      parsed.error.issues.map((issue) => issueAt(issue.path, issue.message)),
    );
  }
  const document = parsed.data as DocumentOfKind<K>;
  const problems = "spec" in document ? findSpecProblems(document.spec) : [];
  return problems.length > 0
    ? failure("invalidDocument", problems)
    : { ok: true, document };
}

export function parseDocument<K extends DocumentKind>(
  kind: K,
  text: string,
): ParseResult<K> {
  return parseWithMigrations(kind, text, MIGRATIONS);
}
