import type { Id } from "../format/primitives.ts";
import { findComponentUsage } from "../usage/component-usage.ts";
import { blockingUnreadable } from "../usage/deletion.ts";
import { referencedIds } from "./refs.ts";
import {
  findComponent,
  type UnreadableFile,
  type WorkspaceContents,
} from "./workspace.ts";

export type MoveToWorkspacePlan =
  /** ids 순서대로 하나씩 옮기면 도중에 멈춰도 소속 규칙이 깨지지 않는다 */
  | { ok: true; ids: Id[] }
  | {
      ok: false;
      reason: "missing" | "duplicateId" | "unopenable" | "cycle";
      ids: Id[];
    };

export type MoveBlocker =
  | { reason: "missing" }
  | { reason: "unreadableFiles"; files: UnreadableFile[] }
  | { reason: "usedByOtherProjects"; projectIds: Id[] }
  | { reason: "containedInWorkspaceComponents"; componentIds: Id[] }
  | { reason: "duplicateId"; projectIds: Id[] };

export type MoveToProjectCheck =
  { ok: true } | { ok: false; blockers: MoveBlocker[] };

function hasFile(
  workspace: WorkspaceContents,
  projectId: Id | null,
  id: Id,
): boolean {
  return (
    findComponent(workspace, { projectId, id }) !== undefined ||
    workspace.unreadable.some(
      (file) =>
        file.kind === "component" &&
        file.projectId === projectId &&
        file.id === id,
    )
  );
}

interface Walk {
  workspace: WorkspaceContents;
  projectId: Id;
  order: Id[];
  visiting: Set<Id>;
}

type Failure = Extract<MoveToWorkspacePlan, { ok: false }>;

/** 안에 든 이 프로젝트의 컴포넌트를 먼저 담는다. */
function visit(state: Walk, id: Id): Failure | null {
  const { workspace, projectId, order, visiting } = state;
  if (order.includes(id)) return null;
  if (visiting.has(id)) {
    return { ok: false, reason: "cycle", ids: [...visiting] };
  }
  // 워크스페이스로 옮기면 다른 프로젝트의 같은 id와도 겹친다.
  const taken = [null, ...workspace.projects.map((project) => project.id)].some(
    (owner) => owner !== projectId && hasFile(workspace, owner, id),
  );
  if (taken) return { ok: false, reason: "duplicateId", ids: [id] };
  const component = findComponent(workspace, { projectId, id });
  if (!component) return { ok: false, reason: "unopenable", ids: [id] };
  visiting.add(id);
  for (const inner of referencedIds(component.document.spec)) {
    const failure = hasFile(workspace, projectId, inner)
      ? visit(state, inner)
      : null;
    if (failure) return failure;
  }
  visiting.delete(id);
  order.push(id);
  return null;
}

export function planMoveToWorkspace(
  workspace: WorkspaceContents,
  { projectId, id }: { projectId: Id; id: Id },
): MoveToWorkspacePlan {
  if (!findComponent(workspace, { projectId, id })) {
    return { ok: false, reason: "missing", ids: [id] };
  }
  const state: Walk = {
    workspace,
    projectId,
    order: [],
    visiting: new Set(),
  };
  return visit(state, id) ?? { ok: true, ids: state.order };
}

export function checkMoveToProject(
  workspace: WorkspaceContents,
  id: Id,
  projectId: Id,
): MoveToProjectCheck {
  if (!findComponent(workspace, { projectId: null, id })) {
    return { ok: false, blockers: [{ reason: "missing" }] };
  }
  const blockers: MoveBlocker[] = [];
  const files = blockingUnreadable(workspace, null);
  if (files.length > 0) blockers.push({ reason: "unreadableFiles", files });
  const usage = findComponentUsage(workspace, { projectId: null, id });
  const others = usage.projects
    .map((project) => project.projectId)
    .filter((other) => other !== projectId);
  if (others.length > 0) {
    blockers.push({ reason: "usedByOtherProjects", projectIds: others });
  }
  const containers = workspace.components
    .filter(
      ({ owner, document }) =>
        owner === null &&
        document.id !== id &&
        referencedIds(document.spec).includes(id),
    )
    .map(({ document }) => document.id);
  if (containers.length > 0) {
    blockers.push({
      reason: "containedInWorkspaceComponents",
      componentIds: containers,
    });
  }
  const duplicates = workspace.projects
    .map((project) => project.id)
    .filter((project) => hasFile(workspace, project, id));
  if (duplicates.length > 0) {
    blockers.push({ reason: "duplicateId", projectIds: duplicates });
  }
  return blockers.length > 0 ? { ok: false, blockers } : { ok: true };
}
