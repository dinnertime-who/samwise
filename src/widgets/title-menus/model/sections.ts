import {
  errorLine,
  openWorkspaceAt,
  type ProjectItem,
  problemText,
  REASON_TEXT,
  recentName,
  reportOpenFailure,
  type Session,
  selectProject,
  showAlert,
} from "../../../entities/workspace";
import { openFolder } from "../../../features/workspace-setup";
import { type RecentWorkspace, revealWorkspace } from "../../../shared/api";
import { shortenPath } from "../../../shared/lib/display-path";
import type { MenuItem, MenuSection } from "../../../shared/ui";

export type MenuDialog =
  | { type: "createWorkspace" }
  | { type: "renameWorkspace" }
  | { type: "newProject" }
  | { type: "settings" }
  | { type: "newId"; folder: string };

type Show = (dialog: MenuDialog) => void;

function recentItem(recent: RecentWorkspace, current: string): MenuItem {
  const { path, missing } = recent;
  return {
    id: path,
    label: recentName(recent),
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
  show: Show,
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
          id: "new",
          label: "새 워크스페이스",
          icon: "plus",
          onSelect: () => show({ type: "createWorkspace" }),
        },
        {
          id: "folder",
          label: "폴더 열기",
          icon: "folder",
          onSelect: openFolder,
        },
      ],
    },
    {
      id: "manage",
      items: [
        {
          id: "rename",
          label: "워크스페이스 이름 바꾸기",
          onSelect: () => show({ type: "renameWorkspace" }),
        },
        {
          id: "reveal",
          label: "폴더 보기",
          onSelect: () =>
            revealWorkspace().catch((error) => showAlert(errorLine(error))),
        },
      ],
    },
  ];
}

function isDuplicate({ problem }: ProjectItem): boolean {
  return problem?.type === "file" && problem.reason === "duplicateProjectId";
}

function projectItem(project: ProjectItem, current: string | null): MenuItem {
  const { folder, id, name, problem, pageCount } = project;
  if (problem) {
    const { where, why } = problemText(problem);
    return {
      id: folder,
      label: name,
      checked: false,
      disabledReason: `${why} (${where})`,
      onSelect: () => {},
    };
  }
  return {
    id: folder,
    label: name,
    checked: id === current,
    hint: `페이지 ${pageCount}개`,
    onSelect: () => {
      if (id) selectProject(id);
    },
  };
}

export function projectSections(session: Session, show: Show): MenuSection[] {
  const { projects, projectId } = session;
  const duplicates = projects.filter(isDuplicate);
  const sections: MenuSection[] = [
    {
      id: "projects",
      title: `${session.workspace.document.name}의 프로젝트`,
      items: projects
        .filter((project) => !isDuplicate(project))
        .map((project) => projectItem(project, projectId)),
    },
  ];
  if (duplicates.length > 0) {
    sections.push({
      id: "duplicates",
      title: REASON_TEXT.duplicateProjectId,
      items: duplicates.map(({ folder }) => ({
        id: `new-id:${folder}`,
        label: `projects/${folder}`,
        hint: "새 id 만들기",
        onSelect: () => show({ type: "newId", folder }),
      })),
    });
  }
  sections.push({
    id: "manage",
    items: [
      {
        id: "new",
        label: "새 프로젝트",
        icon: "plus",
        onSelect: () => show({ type: "newProject" }),
      },
      {
        id: "settings",
        label: "프로젝트 설정",
        disabledReason: projectId ? undefined : "연 프로젝트가 없습니다",
        onSelect: () => show({ type: "settings" }),
      },
    ],
  });
  return sections;
}
