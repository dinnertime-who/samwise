import { openedNow, openWorkspaceAt } from "../../../entities/workspace";

/** 찾은 워크스페이스를 연다. 이미 연 것이면 그대로 둔다. */
export async function openFound(path: string): Promise<void> {
  if (openedNow()?.path !== path) await openWorkspaceAt(path);
}
