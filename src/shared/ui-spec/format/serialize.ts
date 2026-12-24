import { z } from "zod";
import { type AnyDocument, documentSchemas } from "./documents.ts";

const anyDocumentSchema = z.union(Object.values(documentSchemas));

const RECORD_FIELDS = new Set([
  "elements",
  "elementNames",
  "elementSettings",
  "overrides",
]);

function sortRecord(key: string, value: unknown): unknown {
  if (!RECORD_FIELDS.has(key)) return value;
  const entries = Object.entries(value as Record<string, unknown>);
  return Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : 1)));
}

/**
 * 같은 내용은 언제나 같은 글자가 된다. 고정 키는 스키마에 적은 순서,
 * Record의 키는 글자 순서다. 형식에 맞지 않는 문서는 쓰지 않고 던진다.
 */
export function serializeDocument(document: AnyDocument): string {
  const ordered = anyDocumentSchema.parse(document);
  return `${JSON.stringify(ordered, sortRecord, 2)}\n`;
}
