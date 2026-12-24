import type { ElementKey, Id } from "../format/primitives.ts";
import {
  type DocumentRef,
  findProject,
  type ProjectContents,
  type UnreadableFile,
  type WorkspaceContents,
} from "../library/workspace.ts";
import { findChildInsertions, findComponentUsage } from "./component-usage.ts";
import {
  type ElementContainer,
  type ElementReference,
  findElementReferences,
} from "./element-references.ts";

export type DeletionCheck<User> =
  | { ok: true }
  | { ok: false; reason: "unreadableFiles"; files: UnreadableFile[] }
  | { ok: false; reason: "inUse"; users: User[] };

export type AdditionCheck =
  | { ok: true }
  | { ok: false; reason: "hasInsertedChildren"; places: DocumentRef[] };

type UserFinder = (
  workspace: WorkspaceContents,
  target: DocumentRef,
) => DocumentRef[];

/** 같은 프로젝트 안에서 조건에 맞는 문서 */
function inProject(
  find: (project: ProjectContents, id: Id) => { id: Id }[],
  kind: DocumentRef["kind"],
): UserFinder {
  return (workspace, target) => {
    const project = findProject(workspace, target.projectId);
    if (!project) return [];
    return find(project, target.id).map(({ id }) => ({
      kind,
      projectId: project.id,
      id,
    }));
  };
}

const USERS: Record<DocumentRef["kind"], UserFinder> = {
  component: (workspace, target) => {
    const usage = findComponentUsage(workspace, target);
    const refs = (kind: "page" | "component", projectId: Id | null) => {
      return (id: Id): DocumentRef => ({ kind, projectId, id });
    };
    return [
      ...usage.workspaceComponentIds.map(refs("component", null)),
      ...usage.projects.flatMap((project) => [
        ...project.componentIds.map(refs("component", project.projectId)),
        ...project.pageIds.map(refs("page", project.projectId)),
      ]),
    ];
  },
  page: inProject(
    (project, pageId) =>
      project.scenarios.filter((scenario) =>
        scenario.steps.some((step) => step.pageId === pageId),
      ),
    "scenario",
  ),
  role: inProject(
    (project, roleId) =>
      project.scenarios.filter((scenario) => scenario.roleId === roleId),
    "scenario",
  ),
  scenario: inProject(
    (project, scenarioId) =>
      project.roles.filter((role) => role.loginScenarioId === scenarioId),
    "role",
  ),
};

/** 워크스페이스 것은 모든 파일을, 프로젝트 것은 그 프로젝트의 파일을 읽어야 안다. */
export function blockingUnreadable(
  workspace: WorkspaceContents,
  projectId: Id | null,
): UnreadableFile[] {
  return workspace.unreadable.filter(
    (file) => projectId === null || file.projectId === projectId,
  );
}

function judge<User>(
  files: UnreadableFile[],
  findUsers: () => User[],
): DeletionCheck<User> {
  if (files.length > 0) {
    return { ok: false, reason: "unreadableFiles", files };
  }
  const users = findUsers();
  return users.length > 0
    ? { ok: false, reason: "inUse", users }
    : { ok: true };
}

export function findDocumentUsers(
  workspace: WorkspaceContents,
  target: DocumentRef,
): DocumentRef[] {
  return USERS[target.kind](workspace, target);
}

export function checkDeletion(
  workspace: WorkspaceContents,
  target: DocumentRef,
): DeletionCheck<DocumentRef> {
  return judge(blockingUnreadable(workspace, target.projectId), () =>
    findDocumentUsers(workspace, target),
  );
}

export function checkElementDeletion(
  workspace: WorkspaceContents,
  target: ElementContainer,
  elementKey: ElementKey,
): DeletionCheck<ElementReference> {
  return judge(blockingUnreadable(workspace, target.projectId), () =>
    findElementReferences(workspace, target, elementKey),
  );
}

export function checkElementAddition(
  workspace: WorkspaceContents,
  target: { projectId: Id | null; id: Id },
): AdditionCheck {
  const places = findChildInsertions(workspace, target);
  return places.length > 0
    ? { ok: false, reason: "hasInsertedChildren", places }
    : { ok: true };
}
