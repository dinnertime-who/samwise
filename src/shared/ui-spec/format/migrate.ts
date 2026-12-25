import type { DocumentKind } from "./documents.ts";
import { addPlacement } from "./migrations/add-placement.ts";

/** 한 버전 낮은 내용을 다음 버전의 모양으로 바꾼다. formatVersion은 적지 않는다. */
export type Migration = (
  raw: Record<string, unknown>,
  kind: DocumentKind,
) => Record<string, unknown>;

/** 키는 바꾸기 전의 버전이다. */
export type MigrationTable = Readonly<Record<number, Migration>>;

export const MIGRATIONS: MigrationTable = { 1: addPlacement };

export interface MigrationRequest {
  kind: DocumentKind;
  table: MigrationTable;
  target: number;
}

/** 바꿀 방법이 없는 버전이면 null이다. */
export function migrateDocument(
  raw: Record<string, unknown>,
  { kind, table, target }: MigrationRequest,
): Record<string, unknown> | null {
  let current = raw;
  while (Number(current.formatVersion) < target) {
    const version = Number(current.formatVersion);
    const migrate = table[version];
    if (!migrate) return null;
    current = { ...migrate(current, kind), formatVersion: version + 1 };
  }
  return current;
}
