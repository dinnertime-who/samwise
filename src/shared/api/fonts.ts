import { invoke } from "@tauri-apps/api/core";
import type { FontList } from "./types";

/** 연 워크스페이스의 `fonts/`에 있는 글꼴. */
export function listFonts(): Promise<FontList> {
  return invoke("list_fonts");
}
