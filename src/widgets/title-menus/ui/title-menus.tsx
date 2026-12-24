import { useState } from "react";
import { findOpenable, useWorkspace } from "../../../entities/workspace";
import {
  NewIdDialog,
  NewProjectDialog,
  ProjectSettingsDialog,
} from "../../../features/project";
import { CreateWorkspaceDialog } from "../../../features/workspace-setup";
import { MenuButton, Truncate } from "../../../shared/ui";
import {
  type MenuDialog,
  projectSections,
  workspaceSections,
} from "../model/sections";
import { RenameWorkspaceDialog } from "./rename-workspace-dialog";

export function TitleMenus() {
  const view = useWorkspace((state) => state.view);
  const recent = useWorkspace((state) => state.recent);
  const openRequest = useWorkspace((state) => state.projectMenuRequest);
  const lock = useWorkspace((state) => state.lock);
  const blocked = lock?.switching ?? null;
  const [dialog, setDialog] = useState<MenuDialog | null>(null);
  if (view.phase !== "open") return null;
  const { session } = view;
  const current = findOpenable(session, session.projectId);
  const close = () => setDialog(null);
  const workspaceName = session.workspace.document.name;

  return (
    <>
      <MenuButton
        label="워크스페이스"
        width={288}
        sections={workspaceSections(recent, session.path, setDialog, blocked)}
      >
        <Truncate text={workspaceName} />
      </MenuButton>
      <span aria-hidden="true">/</span>
      <MenuButton
        label="프로젝트"
        width={288}
        openRequest={openRequest}
        sections={projectSections(session, setDialog, blocked)}
      >
        <Truncate text={current?.name ?? "프로젝트 선택"} />
      </MenuButton>
      <div className="contents text-ink" data-tauri-drag-region="false">
        {dialog?.type === "createWorkspace" && (
          <CreateWorkspaceDialog onClose={close} />
        )}
        {dialog?.type === "renameWorkspace" && (
          <RenameWorkspaceDialog name={workspaceName} onClose={close} />
        )}
        {dialog?.type === "newProject" && <NewProjectDialog onClose={close} />}
        {dialog?.type === "settings" && current && (
          <ProjectSettingsDialog
            project={current}
            last={session.projects.length <= 1}
            blocked={lock?.deleting}
            onClose={close}
          />
        )}
        {dialog?.type === "newId" && (
          <NewIdDialog folder={dialog.folder} onClose={close} />
        )}
      </div>
    </>
  );
}
