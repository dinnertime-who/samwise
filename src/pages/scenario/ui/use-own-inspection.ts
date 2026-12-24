import { useInspection } from "../../../entities/inspection";
import { useWorkspace } from "../../../entities/workspace";
import type { Id } from "../../../shared/ui-spec";

/** 지금 연 워크스페이스의 이 시나리오에 관한 검수의 상태. 아니면 null */
export function useOwnInspection(projectId: Id, scenarioId: Id) {
  const state = useInspection();
  const workspaceId = useWorkspace((store) =>
    store.view.phase === "open"
      ? store.view.session.workspace.document.id
      : null,
  );
  if (state.phase === "idle" || state.workspaceId !== workspaceId) return null;
  return state.projectId === projectId && state.scenarioId === scenarioId
    ? state
    : null;
}
