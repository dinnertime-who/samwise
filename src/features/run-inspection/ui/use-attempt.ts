import { useStore } from "zustand";
import { useInspection } from "../../../entities/inspection";
import { useWorkspace } from "../../../entities/workspace";
import { flowStore } from "../model/flow";

export function useFlow<T>(
  selector: (state: ReturnType<typeof flowStore.getState>) => T,
): T {
  return useStore(flowStore, selector);
}

/** 지금 연 프로젝트의 검수면 그 상태, 아니면 null. */
export function useProjectInspection() {
  const state = useInspection();
  const view = useWorkspace((store) => store.view);
  if (state.phase === "idle" || view.phase !== "open") return null;
  const { workspace, projectId } = view.session;
  return state.workspaceId === workspace.document.id &&
    state.projectId === projectId
    ? state
    : null;
}
