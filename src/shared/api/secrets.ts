import { invoke } from "@tauri-apps/api/core";
import type { Id } from "./types";

/** 보안 저장소를 열 수 없는 이유 */
export type StoreUnavailable = "locked" | "denied" | "failed";

/** 이 기기의 비밀번호 상태. 비밀번호를 읽어 오는 길은 없다. */
export type PasswordStatus =
  | { state: "registered"; origin: string }
  | { state: "missing" }
  | { state: "unavailable"; reason: StoreUnavailable; message: string };

/** `address`는 검수 주소다. 그 출처에만 이 비밀번호를 입력한다. 이미 있으면 바꾼다. */
export function registerPassword(request: {
  projectId: Id;
  roleId: Id;
  password: string;
  address: string;
}): Promise<PasswordStatus> {
  return invoke("register_password", request);
}

export function removePassword(projectId: Id, roleId: Id): Promise<void> {
  return invoke("remove_password", { projectId, roleId });
}

export function passwordStatus(
  projectId: Id,
  roleId: Id,
): Promise<PasswordStatus> {
  return invoke("password_status", { projectId, roleId });
}
