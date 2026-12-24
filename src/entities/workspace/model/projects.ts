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

/** 화면에서 여는 문서가 아닌 파일은 바로 저장한다. */
async function saveNow<K extends "workspace" | "project">(
  ref: SpecRef,
  current: { hash: string },
  document: DocumentOfKind<K>,
): Promise<void> {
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
  if (!session || name === session.workspace.document.name) return;
  const { document } = session.workspace;
  await saveNow({ kind: "workspace" }, session.workspace, {
    ...document,
    name,
  });
  await refreshRecent();
}

/** 실패하면 던진다. */
export async function renameProject(
  projectId: Id,
  name: string,
): Promise<void> {
  const file = sessionNow()?.projectFiles.get(projectId);
  if (!file || name === file.document.name) return;
  await saveNow({ kind: "project", projectId }, file, {
    ...file.document,
    name,
  });
}

/** `url`은 다듬은 주소다. 비우면 주소를 지운다. 실패하면 던진다. */
export async function setProjectInspectionUrl(
  projectId: Id,
  url: string | undefined,
): Promise<void> {
  const file = sessionNow()?.projectFiles.get(projectId);
  if (!file || url === file.document.inspectionUrl) return;
  const { inspectionUrl: _, ...rest } = file.document;
  await saveNow(
    { kind: "project", projectId },
    file,
    url === undefined ? rest : { ...rest, inspectionUrl: url },
  );
}
