import type { PasswordStatus } from "../../../shared/api/index.ts";
import type { Id } from "../../../shared/ui-spec/index.ts";
import { sessionNow, type WorkspaceStore, workspaceStore } from "./store.ts";

/** 비밀번호는 워크스페이스, 프로젝트, 권한의 id로 찾는다. */
function keyOf(workspaceId: Id, projectId: Id, roleId: Id): string {
  return `${workspaceId}/${projectId}/${roleId}`;
}

/** 보안 저장소에서 알게 된 상태를 둔다. 비밀번호는 담지 않는다. */
export function notePasswordStatus(
  projectId: Id,
  roleId: Id,
  status: PasswordStatus,
): void {
  const session = sessionNow();
  if (!session) return;
  const key = keyOf(session.workspace.document.id, projectId, roleId);
  workspaceStore.setState(({ passwords }) => ({
    passwords: { ...passwords, [key]: status },
  }));
}

/** 앱을 켠 뒤 알게 된 적이 없으면 undefined. */
export function knownPassword(
  { view, passwords }: WorkspaceStore,
  projectId: Id,
  roleId: Id,
): PasswordStatus | undefined {
  if (view.phase !== "open") return undefined;
  const { id } = view.session.workspace.document;
  return passwords[keyOf(id, projectId, roleId)];
}
