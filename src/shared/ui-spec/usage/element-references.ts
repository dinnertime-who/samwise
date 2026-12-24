import { subtreeKeys } from "../edit/tree.ts";
import { joinPath } from "../element-path.ts";
import { expandSpec } from "../expand/expand.ts";
import { componentHost, pageHost } from "../expand/hosts.ts";
import type { ElementOrigin, ExpandHost } from "../expand/types.ts";
import type {
  Action,
  Expectation,
  ScenarioDocument,
} from "../format/documents.ts";
import type { ElementKey, ElementPath, Id } from "../format/primitives.ts";
import { componentRefs } from "../library/refs.ts";
import {
  canReach,
  type DocumentRef,
  findComponent,
  findProject,
  type Owner,
  type WorkspaceContents,
} from "../library/workspace.ts";
import { own } from "../record.ts";

export interface ElementContainer {
  kind: "page" | "component";
  projectId: Owner;
  id: Id;
}

export type ElementReference = { path: ElementPath; document: DocumentRef } & (
  | { type: "action"; connectionId: Id; index: number }
  | { type: "expectation"; stepId: Id; index: number }
  | { type: "elementSetting" }
  | { type: "override"; elementKey: ElementKey }
);

/** 참조를 찾아볼 문서 */
interface Host {
  document: DocumentRef;
  expand: ExpandHost;
}

interface Search {
  workspace: WorkspaceContents;
  target: ElementContainer;
  removed: Set<ElementKey>;
}

function pageHosts(workspace: WorkspaceContents): Host[] {
  return workspace.projects.flatMap((project) =>
    project.pages.map((page) => ({
      document: {
        kind: "page" as const,
        projectId: project.id,
        id: page.id,
      },
      expand: pageHost(page, project.id),
    })),
  );
}

function componentHosts(workspace: WorkspaceContents): Host[] {
  return workspace.components.map((component) => ({
    document: {
      kind: "component" as const,
      projectId: component.owner,
      id: component.document.id,
    },
    expand: componentHost(component),
  }));
}

function findHosts({ workspace, target }: Search): Host[] {
  if (target.kind === "page") {
    return pageHosts(workspace).filter(
      ({ document }) =>
        document.id === target.id && document.projectId === target.projectId,
    );
  }
  return [...pageHosts(workspace), ...componentHosts(workspace)].filter(
    ({ document }) => canReach(document.projectId, target.projectId),
  );
}

function isTargetDocument({ target }: Search, document: DocumentRef): boolean {
  return (
    document.kind === target.kind &&
    document.id === target.id &&
    document.projectId === target.projectId
  );
}

/** 펼친 요소 가운데 지우려는 요소에서 나온 것 */
function findMatches(search: Search, host: Host): Set<ElementPath> {
  const definedIn = search.target.kind === "page" ? null : search.target.id;
  const origins = expandSpec(search.workspace, host.expand).origins;
  const comesFromRemoved = ({ source, placements }: ElementOrigin) =>
    [source, ...placements].some(
      (location) =>
        location.definedIn === definedIn &&
        search.removed.has(location.elementKey),
    );
  return new Set(
    Object.entries(origins)
      .filter(([, origin]) => comesFromRemoved(origin))
      .map(([path]) => path),
  );
}

function targetOf(item: Action | Expectation): ElementPath | null {
  return "target" in item ? item.target : null;
}

function scenarioReferences(
  scenario: ScenarioDocument,
  projectId: Id,
  { pageId, paths }: { pageId: Id; paths: Set<ElementPath> },
): ElementReference[] {
  const document = {
    kind: "scenario" as const,
    projectId,
    id: scenario.id,
  };
  const stepIds = new Set(
    scenario.steps
      .filter((step) => step.pageId === pageId)
      .map((step) => step.id),
  );
  const expectations = scenario.steps
    .filter((step) => stepIds.has(step.id))
    .flatMap((step) =>
      step.expectations.map((expectation, index) => ({
        type: "expectation" as const,
        document,
        stepId: step.id,
        index,
        path: targetOf(expectation) ?? "",
      })),
    );
  const actions = scenario.connections
    .filter((connection) => stepIds.has(connection.from))
    .flatMap((connection) =>
      connection.actions.map((action, index) => ({
        type: "action" as const,
        document,
        connectionId: connection.id,
        index,
        path: targetOf(action) ?? "",
      })),
    );
  return [...expectations, ...actions].filter(({ path }) => paths.has(path));
}

function overrideReferences(
  search: Search,
  host: Host,
  paths: Set<ElementPath>,
): ElementReference[] {
  const isTarget = isTargetDocument(search, host.document);
  return componentRefs(host.expand.spec)
    .filter(({ key }) => !(isTarget && search.removed.has(key)))
    .flatMap(({ key, element }) =>
      Object.keys(element.props.overrides).map((relative) => ({
        type: "override" as const,
        document: host.document,
        elementKey: key,
        path: joinPath(key, relative),
      })),
    )
    .filter(({ path }) => paths.has(path));
}

/** 지우는 문서 자신의 요소별 설정은 요소와 함께 지워지므로 세지 않는다. */
function pageReferences(
  search: Search,
  host: Host,
  paths: Set<ElementPath>,
): ElementReference[] {
  const { projectId, id } = host.document;
  const project = findProject(search.workspace, projectId);
  if (!project) return [];
  const settings = isTargetDocument(search, host.document)
    ? {}
    : (host.expand.elementSettings ?? {});
  return [
    ...Object.keys(settings)
      .filter((path) => paths.has(path))
      .map((path) => ({
        type: "elementSetting" as const,
        document: host.document,
        path,
      })),
    ...project.scenarios.flatMap((scenario) =>
      scenarioReferences(scenario, project.id, { pageId: id, paths }),
    ),
  ];
}

function findTargetSpec({ workspace, target }: Search) {
  if (target.kind === "component") {
    return findComponent(workspace, target)?.document.spec;
  }
  return findProject(workspace, target.projectId)?.pages.find(
    (page) => page.id === target.id,
  )?.spec;
}

/**
 * 요소(와 그 안의 요소)를 가리키는 곳: 시나리오의 행동과 기대 결과,
 * 요소별 설정, 바꾼 값. 컴포넌트 안의 요소는 모든 프로젝트에서 찾는다.
 */
export function findElementReferences(
  workspace: WorkspaceContents,
  target: ElementContainer,
  elementKey: ElementKey,
): ElementReference[] {
  const search: Search = { workspace, target, removed: new Set() };
  const spec = findTargetSpec(search);
  if (!spec || !own(spec.elements, elementKey)) return [];
  search.removed = subtreeKeys(spec, elementKey);
  return findHosts(search).flatMap((host) => {
    const paths = findMatches(search, host);
    if (paths.size === 0) return [];
    const overrides = overrideReferences(search, host, paths);
    return host.document.kind === "page"
      ? [...overrides, ...pageReferences(search, host, paths)]
      : overrides;
  });
}
