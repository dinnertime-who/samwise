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

/** 어떤 파일의 해시와도 같지 않아, 이 값으로 저장하면 쓰지 않고 거절된다. */
const UNMATCHABLE_HASH = "";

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

type Attempt = { file: SpecFile } | { error: AppError };

async function attempt(ports: FilePorts, ref: SpecRef): Promise<Attempt> {
  try {
    return { file: await ports.read(ref) };
  } catch (error) {
    return { error: toAppError(error) };
  }
}

function describe(read: Attempt, hash: string | null): ReadResult {
  if ("file" in read) return classify(read.file);
  const { error } = read;
  if (error.code === "fileMissing") return { kind: "deleted" };
  const reason = brokenReason(error);
  return reason
    ? { kind: "broken", reason, issues: [], hash }
    : { kind: "error", error };
}

/** Rust가 읽기를 거절한 파일의 해시는 거절되는 저장으로만 알 수 있다. */
async function probeHash(
  ports: FilePorts,
  ref: SpecRef,
  text: string,
): Promise<string | null> {
  try {
    await ports.save(ref, text, UNMATCHABLE_HASH);
    return null;
  } catch (error) {
    const { code, hash } = toAppError(error);
    return code === "fileChanged" ? (hash ?? null) : null;
  }
}

export async function readOutside(
  ports: FilePorts,
  ref: SpecRef,
  draftText: string,
): Promise<ReadResult> {
  const first = await attempt(ports, ref);
  if ("file" in first || !brokenReason(first.error)) {
    return describe(first, null);
  }
  // 해시를 먼저 얻고 다시 읽는다. 그 사이 또 바뀌면 옛 해시라서 저장이 거절된다.
  const hash = await probeHash(ports, ref, draftText);
  return describe(await attempt(ports, ref), hash);
}
