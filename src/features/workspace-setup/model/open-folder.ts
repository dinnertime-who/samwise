import {
  openWorkspaceAt,
  refreshRecent,
  reportOpenFailure,
} from "../../../entities/workspace";
import { relocateRecentWorkspace } from "../../../shared/api";
import { pickFolder } from "../../../shared/lib/pick-folder";

/** '폴더 열기'. 고르지 않으면 아무것도 하지 않는다. */
export async function openFolder(): Promise<void> {
  const path = await pickFolder("워크스페이스 폴더 열기");
  if (path) await openWorkspaceAt(path);
}

/** '폴더 찾기'. 옮긴 폴더를 다시 잇고 연다. */
export async function locateWorkspace(from: string): Promise<void> {
  const to = await pickFolder("옮긴 워크스페이스 폴더 찾기");
  if (!to) return;
  try {
    await relocateRecentWorkspace({ from, to });
  } catch (error) {
    reportOpenFailure(to, error);
    return;
  }
  await refreshRecent();
  await openWorkspaceAt(to);
}
