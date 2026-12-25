export type AppErrorCode =
  | "folderMissing"
  | "notFolder"
  | "notWorkspace"
  | "workspaceBroken"
  | "newerFormat"
  | "invalidName"
  | "folderExists"
  | "alreadyWorkspace"
  | "differentWorkspace"
  | "readFailed"
  | "writeFailed";

/** 워크스페이스 파일을 읽지 못한 이유 */
export type BrokenReason =
  "invalidId" | "symlink" | "unreadable" | "invalidJson";

/** Rust 명령이 실패하면 던지는 값 */
export type AppError = {
  code: AppErrorCode;
  message: string;
  /** `workspaceBroken`의 이유 */
  reason?: BrokenReason;
};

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
