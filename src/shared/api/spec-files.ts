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

export function trashSpec(request: {
  ref: SpecRef;
  expectedHash: string;
}): Promise<void> {
  return invoke("trash_spec", request);
}

export function revealSpec(ref: SpecRef): Promise<void> {
  return invoke("reveal_spec", { ref });
}
