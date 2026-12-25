import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { Id, OpenedWorkspace, WorkspaceChanged } from "./types";

/** `start`에서 고르기 창을 연다. 없으면 새 워크스페이스의 기본 위치다. */
export function chooseFolder(
  title: string,
  start?: string,
): Promise<string | null> {
  return invoke("choose_folder", { title, start });
}

/** 새 워크스페이스를 만들 기본 위치. 아직 없는 폴더일 수 있고, 만들 때 함께 만든다. */
export function defaultWorkspaceParent(): Promise<string> {
  return invoke("default_workspace_parent");
}

type FoundWorkspace = { path: string; name: string };

/** 고른 폴더의 바깥(`inside`)이나 바로 아래(`contains`)에 있는 워크스페이스. */
export type NearbyWorkspaces = {
  kind: "inside" | "contains";
  path: string;
  workspaces: FoundWorkspace[];
};

type FolderCheck =
  | { kind: "workspace"; path: string }
  | { kind: "plain"; path: string }
  | NearbyWorkspaces;

/** 고른 폴더가 워크스페이스인지 알아낸다. 경로는 링크를 푼 것이다. */
export function checkFolder(path: string): Promise<FolderCheck> {
  return invoke("check_folder", { path });
}

/** 앱 밖에서 두 번 누른 워크스페이스의 폴더. 한 번 가져가면 비운다. */
export function takeOpenRequest(): Promise<string | null> {
  return invoke("take_open_request");
}

export function onOpenRequested(listener: () => void): Promise<UnlistenFn> {
  return listen("open-requested", listener);
}

interface NewWorkspace {
  name: string;
  projectName: string;
  projectFolder: string;
}

/** `parent`에 워크스페이스 이름의 폴더를 만든다. */
export function createWorkspace(
  request: NewWorkspace & { parent: string },
): Promise<OpenedWorkspace> {
  return invoke("create_workspace", { ...request });
}

export function createWorkspaceHere(
  request: NewWorkspace & { path: string },
): Promise<OpenedWorkspace> {
  return invoke("create_workspace_here", { ...request });
}

export function openWorkspace(path: string): Promise<OpenedWorkspace> {
  return invoke("open_workspace", { path });
}

export function reloadWorkspace(): Promise<OpenedWorkspace> {
  return invoke("reload_workspace");
}

export function closeWorkspace(): Promise<void> {
  return invoke("close_workspace");
}

/** `text`는 새 `project.json`의 내용이다. */
export function createProject(request: {
  folder: string;
  text: string;
}): Promise<OpenedWorkspace> {
  return invoke("create_project", request);
}

export function resetProjectId(folder: string): Promise<OpenedWorkspace> {
  return invoke("reset_project_id", { folder });
}

export function trashProject(projectId: Id): Promise<OpenedWorkspace> {
  return invoke("trash_project", { projectId });
}

export function revealWorkspace(): Promise<void> {
  return invoke("reveal_workspace");
}

/** 앱이 직접 저장해 생긴 변경은 오지 않는다. */
export function onWorkspaceChanged(
  listener: (changes: WorkspaceChanged) => void,
): Promise<UnlistenFn> {
  return listen<WorkspaceChanged>("workspace-changed", (event) =>
    listener(event.payload),
  );
}
