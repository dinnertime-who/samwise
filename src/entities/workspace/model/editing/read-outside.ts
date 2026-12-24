import {
  type AppError,
  isAppError,
  type SavedSpec,
  type SpecFile,
  type SpecRef,
} from "../../../../shared/api/index.ts";
import {
  parseDocument,
  serializeDocument,
} from "../../../../shared/ui-spec/index.ts";
import type { BrokenReason, ReadResult } from "./types.ts";

export interface FilePorts {
  save(
    ref: SpecRef,
    text: string,
    expectedHash: string | null,
  ): Promise<SavedSpec>;
  read(ref: SpecRef): Promise<SpecFile>;
}

export function toAppError(error: unknown): AppError {
  return isAppError(error)
    ? error
    : { code: "writeFailed", message: String(error) };
}

function classify({ ref, hash, modifiedAt, text }: SpecFile): ReadResult {
  const parsed = parseDocument(ref.kind, text);
  if (!parsed.ok) {
    const { reason, issues } = parsed;
    // 새 형식의 파일은 덮어쓸 수 없다.
    const overwritable = reason === "newerFormat" ? null : hash;
    return { kind: "broken", reason, issues, hash: overwritable };
  }
  const { document } = parsed;
  const snapshot = { document, text: serializeDocument(document) };
  return { kind: "changed", hash, modifiedAt, snapshot };
}

function brokenReason({ code, reason }: AppError): BrokenReason | null {
  if (reason) return reason;
  if (code === "newerFormat" || code === "symlink") return code;
  return code === "fileInvalid" ? "unreadable" : null;
}

function failed(error: AppError): ReadResult {
  if (error.code === "fileMissing") return { kind: "deleted" };
  const reason = brokenReason(error);
  return reason
    ? { kind: "broken", reason, issues: [], hash: error.hash ?? null }
    : { kind: "error", error };
}

export async function readOutside(
  ports: FilePorts,
  ref: SpecRef,
): Promise<ReadResult> {
  try {
    return classify(await ports.read(ref));
  } catch (error) {
    return failed(toAppError(error));
  }
}
