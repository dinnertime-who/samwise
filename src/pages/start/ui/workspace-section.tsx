import { useState } from "react";
import { useWorkspace } from "../../../entities/workspace";
import {
  CreateWorkspaceDialog,
  OpenFailureView,
  openFolder,
} from "../../../features/workspace-setup";
import { Button } from "../../../shared/ui";
import { RecentList } from "./recent-list";

/** 워크스페이스를 만들거나 여는 곳. 열지 못한 이유와 최근 목록도 여기에 둔다. */
export function WorkspaceSection() {
  const view = useWorkspace((state) => state.view);
  const recent = useWorkspace((state) => state.recent);
  const [creating, setCreating] = useState(false);
  const failure = view.phase === "start" ? view.error : undefined;

  return (
    <section aria-labelledby="start-workspaces">
      <div className="flex items-center gap-2 border-border border-b pb-3">
        <h2
          id="start-workspaces"
          className="min-w-0 flex-1 font-semibold text-base"
        >
          워크스페이스
        </h2>
        <Button onClick={openFolder}>폴더 열기</Button>
        <Button variant="primary" onClick={() => setCreating(true)}>
          새 워크스페이스 만들기
        </Button>
      </div>
      {failure && (
        <div className="my-4 rounded-xl border border-border p-4">
          <OpenFailureView failure={failure} />
        </div>
      )}
      {recent.length > 0 ? (
        <RecentList recent={recent} />
      ) : (
        <p className="py-16 text-center text-muted-foreground">
          아직 연 워크스페이스가 없습니다
        </p>
      )}
      {creating && <CreateWorkspaceDialog onClose={() => setCreating(false)} />}
    </section>
  );
}
