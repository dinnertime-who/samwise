import { useState } from "react";
import {
  dismissAlert,
  forgetRecent,
  openWorkspaceAt,
  useWorkspace,
} from "../../../entities/workspace";
import {
  CreateWorkspaceDialog,
  locateWorkspace,
  OpenFailureView,
  openFolder,
} from "../../../features/workspace-setup";
import type { RecentWorkspace } from "../../../shared/api";
import { shortenPath } from "../../../shared/lib/display-path";
import { Button, Icon, Notice, Truncate } from "../../../shared/ui";
import { AppShell } from "../../../widgets/app-shell";

export function StartPage() {
  const view = useWorkspace((state) => state.view);
  const recent = useWorkspace((state) => state.recent);
  const alert = useWorkspace((state) => state.alert);
  const [creating, setCreating] = useState(false);
  const failure = view.phase === "start" ? view.error : undefined;

  return (
    <AppShell
      notice={
        alert && (
          <Notice
            tone="error"
            message={alert}
            actions={<Button onClick={dismissAlert}>닫기</Button>}
          />
        )
      }
    >
      <div className="mx-auto w-120 pt-40 pb-10">
        <h1 className="font-bold text-app">samwise</h1>
        <p className="mt-1 text-sub">
          컴포넌트와 페이지를 설계하고, 실제 사이트가 설계대로인지 검수합니다.
        </p>
        <div className="mt-5 flex gap-2">
          <Button size="lg" variant="primary" onClick={() => setCreating(true)}>
            새 워크스페이스 만들기
          </Button>
          <Button size="lg" onClick={openFolder}>
            폴더 열기
          </Button>
        </div>
        {failure && (
          <div className="mt-6 rounded-box border border-line p-4">
            <OpenFailureView failure={failure} />
          </div>
        )}
        {recent.length > 0 && (
          <section className="mt-9">
            <h2 className="border-line border-b pb-2 font-semibold text-label text-sub">
              최근 워크스페이스
            </h2>
            <ul>
              {recent.map((workspace) => (
                <RecentRow key={workspace.path} workspace={workspace} />
              ))}
            </ul>
          </section>
        )}
      </div>
      {creating && <CreateWorkspaceDialog onClose={() => setCreating(false)} />}
    </AppShell>
  );
}

function RecentText({ workspace }: { workspace: RecentWorkspace }) {
  return (
    <>
      <Icon name="folder" className="shrink-0 text-sub" />
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <Truncate
          // `samwise.json`에 이름이 없으면 폴더 이름을 쓴다.
          text={workspace.name || (workspace.path.split("/").pop() ?? "")}
          className="font-semibold"
        />
        <Truncate
          text={shortenPath(workspace.path)}
          keep="end"
          className="text-label text-sub"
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
      <li className="flex min-h-14 items-center gap-4 border-line border-b px-2.5 py-2">
        <RecentText workspace={workspace} />
        <Button onClick={() => locateWorkspace(path)}>폴더 찾기</Button>
        <Button onClick={() => forgetRecent(path)}>목록에서 빼기</Button>
      </li>
    );
  }
  return (
    <li className="border-line border-b">
      <button
        type="button"
        onClick={() => openWorkspaceAt(path)}
        className="flex min-h-14 w-full items-center gap-4 px-2.5 py-2 hover:bg-chrome focus-visible:-outline-offset-2"
      >
        <RecentText workspace={workspace} />
        <span className="text-label text-sub">프로젝트 {projectCount}개</span>
      </button>
    </li>
  );
}
