import {
  openWorkspaceAt,
  refreshRecent,
  reportOpenFailure,
} from "../../../entities/workspace";
import { relocateRecentWorkspace } from "../../../shared/api";
import { pickFolder } from "../../../shared/lib/pick-folder";

/** '폴더 찾기'. 옮긴 폴더를 다시 잇고 연다. */
export async function locateWorkspace(from: string): Promise<void> {
  const to = await pickFolder("옮긴 워크스페이스 폴더 찾기", from);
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
