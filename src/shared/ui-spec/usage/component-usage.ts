import type { Id } from "../format/primitives.ts";
import { componentRefs, referencedIds } from "../library/refs.ts";
import {
  canReach,
  type DocumentRef,
  type LibraryComponent,
  type Owner,
  type UnreadableFile,
  type WorkspaceContents,
} from "../library/workspace.ts";

export interface ComponentTarget {
  projectId: Owner;
  id: Id;
}

export interface ComponentUsage {
  /** 이 컴포넌트를 바로 또는 묶음을 거쳐 쓰는 페이지와 컴포넌트 */
  projects: { projectId: Id; pageIds: Id[]; componentIds: Id[] }[];
  workspaceComponentIds: Id[];
  /** 있으면 수가 빠졌을 수 있다 */
  unreadable: UnreadableFile[];
}

/** target을 바로 또는 여러 단계를 거쳐 담는 컴포넌트 */
function findContainers(
  workspace: WorkspaceContents,
  target: ComponentTarget,
): Set<LibraryComponent | ComponentTarget> {
  const used = new Set<LibraryComponent | ComponentTarget>([target]);
  const pending: ComponentTarget[] = [target];
  for (let index = 0; index < pending.length; index += 1) {
    const inner = pending[index];
    for (const component of workspace.components) {
      const { owner, document } = component;
      const isTarget = owner === target.projectId && document.id === target.id;
      if (
        !isTarget &&
        !used.has(component) &&
        canReach(owner, inner.projectId) &&
        referencedIds(document.spec).includes(inner.id)
      ) {
        used.add(component);
        pending.push({ projectId: owner, id: document.id });
      }
    }
  }
  used.delete(target);
  return used;
}

export function findComponentUsage(
  workspace: WorkspaceContents,
  target: ComponentTarget,
): ComponentUsage {
  const containers = [...findContainers(workspace, target)].flatMap((item) =>
    "document" in item ? [item] : [],
  );
  const used = [
    target,
    ...containers.map(({ owner, document }) => ({
      projectId: owner,
      id: document.id,
    })),
  ];
  const idsOwnedBy = (owner: Owner) =>
    containers
      .filter((item) => item.owner === owner)
      .map((item) => item.document.id);
  const projects = workspace.projects.map((project) => ({
    projectId: project.id,
    componentIds: idsOwnedBy(project.id),
    pageIds: project.pages
      .filter((page) =>
        referencedIds(page.spec).some((id) =>
          used.some(
            (item) => item.id === id && canReach(project.id, item.projectId),
          ),
        ),
      )
      .map((page) => page.id),
  }));
  return {
    projects: projects.filter(
      (item) => item.pageIds.length > 0 || item.componentIds.length > 0,
    ),
    workspaceComponentIds: idsOwnedBy(null),
    unreadable: workspace.unreadable,
  };
}

/** 자식 요소를 넣어 둔 자리. 있으면 원본에 요소를 더할 수 없다. */
export function findChildInsertions(
  workspace: WorkspaceContents,
  target: ComponentTarget,
): DocumentRef[] {
  const inserts = (spec: LibraryComponent["document"]["spec"]) =>
    componentRefs(spec).some(
      ({ element }) =>
        element.props.componentId === target.id && element.children.length > 0,
    );
  const components = workspace.components
    .filter(
      ({ owner, document }) =>
        canReach(owner, target.projectId) && inserts(document.spec),
    )
    .map(({ owner, document }) => ({
      kind: "component" as const,
      projectId: owner,
      id: document.id,
    }));
  const pages = workspace.projects
    .filter((project) => canReach(project.id, target.projectId))
    .flatMap((project) =>
      project.pages
        .filter((page) => inserts(page.spec))
        .map((page) => ({
          kind: "page" as const,
          projectId: project.id,
          id: page.id,
        })),
    );
  return [...components, ...pages];
}
