import type { RecentWorkspace } from "../../../shared/api/index.ts";

/** `workspace.samwise`에 이름이 없으면 폴더 이름을 쓴다. */
export function recentName({ name, path }: RecentWorkspace): string {
  return name || (path.split(/[\\/]/).filter(Boolean).pop() ?? path);
}
