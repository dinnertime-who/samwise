import { useState } from "react";
import { useWorkspace, workspaceName } from "../../../entities/workspace";
import { AddWorkspaceDialog } from "../../../features/workspace-setup";
import { MenuButton, Truncate } from "../../../shared/ui";
import { workspaceSections } from "../model/sections";

/** 창 제목줄의 워크스페이스 이름. 누르면 다른 워크스페이스로 옮겨 간다. */
export function WorkspaceMenu() {
  const view = useWorkspace((state) => state.view);
  const recent = useWorkspace((state) => state.recent);
  const [adding, setAdding] = useState(false);
  if (view.phase !== "open") return null;
  const { workspace } = view;

  return (
    <>
      <MenuButton
        label="워크스페이스"
        sections={workspaceSections(recent, workspace.path, () =>
          setAdding(true),
        )}
      >
        <Truncate text={workspaceName(workspace)} />
      </MenuButton>
      {adding && (
        <div
          className="contents text-foreground"
          data-tauri-drag-region="false"
        >
          <AddWorkspaceDialog onClose={() => setAdding(false)} />
        </div>
      )}
    </>
  );
}
