import {
  forgetRecent,
  openWorkspaceAt,
  workspaceName,
} from "../../../entities/workspace";
import { locateWorkspace } from "../../../features/workspace-setup";
import type { RecentWorkspace } from "../../../shared/api";
import { shortenPath } from "../../../shared/lib/display-path";
import {
  Button,
  Icon,
  IconButton,
  Tooltip,
  Truncate,
} from "../../../shared/ui";

export function RecentList({ recent }: { recent: RecentWorkspace[] }) {
  return (
    <ul aria-label="최근 워크스페이스">
      {recent.map((workspace) => (
        <RecentRow key={workspace.path} workspace={workspace} />
      ))}
    </ul>
  );
}

function RecentText({ workspace }: { workspace: RecentWorkspace }) {
  return (
    <>
      <Icon name="folder" className="shrink-0 text-muted-foreground" />
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <Truncate text={workspaceName(workspace)} className="font-semibold" />
        <Truncate
          text={shortenPath(workspace.path)}
          keep="end"
          className="text-xs text-muted-foreground"
        />
        {workspace.missing && <span>폴더를 찾을 수 없습니다</span>}
      </span>
    </>
  );
}

function RecentRow({ workspace }: { workspace: RecentWorkspace }) {
  const { path, missing, projectCount } = workspace;
  if (missing) {
    return (
      <li className="flex min-h-14 items-center gap-4 border-border border-b px-2.5 py-2">
        <RecentText workspace={workspace} />
        <Button onClick={() => locateWorkspace(path)}>폴더 찾기</Button>
        <Button onClick={() => forgetRecent(path)}>목록에서 빼기</Button>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-1 border-border border-b">
      <button
        type="button"
        onClick={() => openWorkspaceAt(path)}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-4 px-2.5 py-2 hover:bg-muted focus-visible:-outline-offset-2"
      >
        <RecentText workspace={workspace} />
        <span className="text-xs text-muted-foreground">
          프로젝트 {projectCount}개
        </span>
      </button>
      <Tooltip text="목록에서 빼기. 폴더는 지우지 않습니다">
        <IconButton
          icon="close"
          label={`${workspaceName(workspace)} 목록에서 빼기`}
          onClick={() => forgetRecent(path)}
        />
      </Tooltip>
    </li>
  );
}
