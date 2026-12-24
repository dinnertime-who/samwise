import {
  createProject as createProjectFolder,
  resetProjectId,
  type SpecRef,
  saveSpec,
  trashProject,
} from "../../../shared/api/index.ts";
import {
  createProject,
  type DocumentOfKind,
  type Id,
  serializeDocument,
} from "../../../shared/ui-spec/index.ts";
import { closeDocument, leaveDocument } from "./leave.ts";
import { refreshRecent, remember, show } from "./open.ts";
import { applyLoaded, deriveSession, findOpenable } from "./session.ts";
import { sessionNow, updateSession } from "./store.ts";

export async function selectProject(projectId: Id): Promise<void> {
  const session = sessionNow();
  if (!session || session.projectId === projectId) return;
  if (!findOpenable(session, projectId)) return;
  if (!(await leaveDocument())) return;
  closeDocument();
  updateSession((current) => deriveSession({ ...current, projectId }));
  await remember(projectId);
}

/** 실패하면 던진다. 거짓이면 연 문서를 떠나지 않았다. */
export async function addProject({
  name,
  folder,
}: {
  name: string;
  folder: string;
}): Promise<boolean> {
  if (!(await leaveDocument())) return false;
  const document = createProject(name);
  const opened = await createProjectFolder({
    folder,
    text: serializeDocument(document),
  });
  closeDocument();
  show(opened, document.id);
  await remember(document.id);
  return true;
}

/** 실패하면 던진다. 거짓이면 연 문서를 떠나지 않았다. */
export async function removeProject(projectId: Id): Promise<boolean> {
  if (!(await leaveDocument())) return false;
  const opened = await trashProject(projectId);
  closeDocument();
  const current = sessionNow()?.projectId ?? null;
  show(opened, current === projectId ? null : current);
  const next = sessionNow()?.projectId;
  if (next) await remember(next);
  await refreshRecent();
  return true;
}

/** 겹친 id의 폴더 하나에 새 id를 준다. 실패하면 던진다. */
export async function giveNewProjectId(folder: string): Promise<void> {
  const opened = await resetProjectId(folder);
  show(opened, sessionNow()?.projectId ?? null);
}

async function rename<K extends "workspace" | "project">(
  ref: SpecRef,
  current: { hash: string; document: DocumentOfKind<K> },
  name: string,
): Promise<void> {
  if (name === current.document.name) return;
  const document = { ...current.document, name };
  const saved = await saveSpec({
    ref,
    text: serializeDocument(document),
    expectedHash: current.hash,
  });
  updateSession((session) => applyLoaded(session, { ref, ...saved, document }));
}

/** 실패하면 던진다. */
export async function renameWorkspace(name: string): Promise<void> {
  const session = sessionNow();
  if (!session) return;
  await rename({ kind: "workspace" }, session.workspace, name);
  await refreshRecent();
}

/** 실패하면 던진다. */
export async function renameProject(
  projectId: Id,
  name: string,
): Promise<void> {
  const file = sessionNow()?.projectFiles.get(projectId);
  if (!file) return;
  await rename({ kind: "project", projectId }, file, name);
}
