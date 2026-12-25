import {
  leaveToStart,
  openWorkspaceAt,
  reportOpenFailure,
  workspaceName,
} from "../../../entities/workspace";
import type { RecentWorkspace } from "../../../shared/api";
import { shortenPath } from "../../../shared/lib/display-path";
import type { MenuItem, MenuSection } from "../../../shared/ui";

function recentItem(recent: RecentWorkspace, current: string): MenuItem {
  const { path, missing } = recent;
  return {
    id: path,
    label: workspaceName(recent),
    checked: path === current,
    hint: missing ? "폴더를 찾을 수 없음" : shortenPath(path),
    onSelect: () => {
      if (path === current) return;
      // 찾지 못한 폴더는 '폴더 찾기'와 '목록에서 빼기'를 보여준다.
      if (missing) {
        reportOpenFailure(path, {
          code: "folderMissing",
          message: `폴더를 찾지 못했습니다: ${path}`,
        });
      } else openWorkspaceAt(path);
    },
  };
}

export function workspaceSections(
  recent: RecentWorkspace[],
  current: string,
  onAdd: () => void,
): MenuSection[] {
  return [
    {
      id: "recent",
      title: "최근 워크스페이스",
      items: recent.map((item) => recentItem(item, current)),
    },
    {
      id: "open",
      items: [
        {
          id: "add",
          label: "워크스페이스 추가",
          icon: "plus",
          onSelect: onAdd,
        },
        {
          id: "start",
          label: "첫 화면으로",
          icon: "home",
          onSelect: leaveToStart,
        },
      ],
    },
  ];
}
