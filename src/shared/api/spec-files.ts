import { invoke } from "@tauri-apps/api/core";
import type { Id, SavedSpec, SpecFile, SpecRef } from "./types";

export function readSpec(ref: SpecRef): Promise<SpecFile> {
  return invoke("read_spec", { ref });
}

/** `expectedHash`는 마지막으로 읽은 내용의 해시다. 새 파일이면 null. */
export function saveSpec(request: {
  ref: SpecRef;
  text: string;
  expectedHash: string | null;
}): Promise<SavedSpec> {
  return invoke("save_spec", request);
}

/** `from`과 `to`는 프로젝트 id이고, null은 워크스페이스다. */
export function moveComponent(request: {
  id: Id;
  from: Id | null;
  to: Id | null;
  expectedHash: string;
}): Promise<SpecFile> {
  return invoke("move_component", request);
}

/** 이 기기에서 함께 지울 것. 지우기 전에 알린다. */
export interface DeletionPreview {
  /** 등록한 비밀번호의 수 */
  passwords: number;
  /** 보안 저장소를 열 수 없어 비밀번호가 있는지 모른다 */
  passwordsUnknown: boolean;
  /** 확인 기록이 있는 시나리오의 수 */
  approvals: number;
  /** 보관한 검수 결과의 수 */
  results: number;
}

/** 프로젝트는 `{ kind: "project", projectId }`로 묻는다. */
export function deletionPreview(ref: SpecRef): Promise<DeletionPreview> {
  return invoke("deletion_preview", { ref });
}

/** 시나리오와 권한은 이 기기의 것도 함께 지운다. 검수 중이면 `deleteWhileInspecting`이다. */
export function trashSpec(request: {
  ref: SpecRef;
  expectedHash: string;
}): Promise<void> {
  return invoke("trash_spec", request);
}

export function revealSpec(ref: SpecRef): Promise<void> {
  return invoke("reveal_spec", { ref });
}
