import type { ProblemReason } from "./types";

export type AppErrorCode =
  | "inspectorStart"
  | "inspectorStopped"
  | "inspectorMessage"
  | "inspectorBusy"
  | "browserDownloadBusy"
  | "browserDownload"
  | "passwordMissing"
  | "passwordOriginMismatch"
  | "invalidAddress"
  | "secretStoreLocked"
  | "secretStoreDenied"
  | "secretStore"
  | "deleteWhileInspecting"
  | "folderMissing"
  | "notFolder"
  | "notWorkspace"
  | "workspaceBroken"
  | "newerFormat"
  | "noWorkspace"
  | "invalidName"
  | "invalidSpec"
  | "fileInvalid"
  | "symlink"
  | "fileChanged"
  | "fileMissing"
  | "fileExists"
  | "folderExists"
  | "alreadyWorkspace"
  | "duplicateId"
  | "lastProject"
  | "differentWorkspace"
  | "readFailed"
  | "writeFailed"
  | "trashFailed"
  | "unsupported";

/** Rust 명령이 실패하면 던지는 값. */
export interface AppError {
  code: AppErrorCode;
  message: string;
  /** `fileChanged`, `fileInvalid`일 때 지금 디스크의 해시. 이 값으로 다시 저장하면 덮어쓴다. */
  hash?: string;
  /** `workspaceBroken`, `invalidSpec`, `fileInvalid`의 이유. */
  reason?: ProblemReason;
}

/** 인자 형식이 틀려 Tauri가 거절한 오류는 글자라서 여기에 들지 않는다. */
export function isAppError(value: unknown): value is AppError {
  return (
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    typeof value.code === "string" &&
    "message" in value &&
    typeof value.message === "string"
  );
}
