import type {
  ComponentDocument,
  PageDocument,
  RoleDocument,
  ScenarioDocument,
} from "../format/documents.ts";
import type { Id } from "../format/primitives.ts";

/** 프로젝트 id. null은 워크스페이스다. */
export type Owner = Id | null;

/** 컴포넌트의 소속은 파일이 아니라 놓인 폴더로 정한다. */
export interface LibraryComponent {
  owner: Owner;
  document: ComponentDocument;
}

/** 읽지 못한 파일. 소속과 종류는 폴더로, id는 파일 이름으로 안다. */
export interface UnreadableFile {
  kind: "project" | "component" | "page" | "role" | "scenario";
  projectId: Owner;
  id: Id | null;
}

export interface ComponentLibrary {
  components: LibraryComponent[];
  unreadable: UnreadableFile[];
}

export interface ProjectContents {
  id: Id;
  inspectionUrl?: string;
  pages: PageDocument[];
  roles: RoleDocument[];
  scenarios: ScenarioDocument[];
}

export interface WorkspaceContents extends ComponentLibrary {
  projects: ProjectContents[];
}

export interface DocumentRef {
  kind: "component" | "page" | "role" | "scenario";
  projectId: Owner;
  id: Id;
}

export function findProject(
  workspace: WorkspaceContents,
  projectId: Owner,
): ProjectContents | undefined {
  return workspace.projects.find((project) => project.id === projectId);
}

export function findComponent(
  library: ComponentLibrary,
  { projectId, id }: { projectId: Owner; id: Id },
): LibraryComponent | undefined {
  return library.components.find(
    (component) =>
      component.owner === projectId && component.document.id === id,
  );
}

/**
 * from에 있는 문서가 target에 있는 컴포넌트를 가리킬 수 있는지.
 * 워크스페이스 컴포넌트가 프로젝트 컴포넌트를 담은 파일도 '쓰는 곳'으로 센다.
 */
export function canReach(from: Owner, target: Owner): boolean {
  return target === null || from === null || from === target;
}
