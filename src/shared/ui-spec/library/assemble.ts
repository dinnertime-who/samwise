import type {
  ComponentDocument,
  PageDocument,
  RoleDocument,
  ScenarioDocument,
} from "../format/documents.ts";
import type { Id } from "../format/primitives.ts";
import type {
  DocumentRef,
  ProjectContents,
  UnreadableFile,
  WorkspaceContents,
} from "./workspace.ts";

export interface ContentsSource {
  /** 열 수 있는 프로젝트 */
  projects: { id: Id; inspectionUrl?: string }[];
  documents: Iterable<{
    ref: DocumentRef;
    document:
      | ComponentDocument
      | PageDocument
      | RoleDocument
      | ScenarioDocument;
  }>;
  unreadable: UnreadableFile[];
}

/** 읽은 문서를 소속과 종류에 따라 담는다. 화면과 검수기가 함께 쓴다. */
export function assembleContents({
  projects,
  documents,
  unreadable,
}: ContentsSource): WorkspaceContents {
  const byId = new Map<Id, ProjectContents>();
  for (const { id, inspectionUrl } of projects) {
    byId.set(id, {
      id,
      ...(inspectionUrl !== undefined && { inspectionUrl }),
      pages: [],
      roles: [],
      scenarios: [],
    });
  }
  const contents: WorkspaceContents = {
    projects: [...byId.values()],
    components: [],
    unreadable: [...unreadable],
  };
  for (const { ref, document } of documents) {
    const { kind, projectId } = ref;
    if (kind === "component") {
      contents.components.push({
        owner: projectId,
        document: document as ComponentDocument,
      });
      continue;
    }
    const project = projectId === null ? undefined : byId.get(projectId);
    if (kind === "page") project?.pages.push(document as PageDocument);
    else if (kind === "role") project?.roles.push(document as RoleDocument);
    else project?.scenarios.push(document as ScenarioDocument);
  }
  return contents;
}

const FOLDER_KINDS: Record<string, UnreadableFile["kind"]> = {
  components: "component",
  pages: "page",
  roles: "role",
  scenarios: "scenario",
};

const ID = /^[a-z0-9]{1,64}$/;

/**
 * `components/x.json`이나 `projects/<폴더>/pages/x.json` 같은 문제의 위치를 나눈다.
 * `folders`에 없는 프로젝트 폴더의 파일은 소속이 null이다.
 */
export function locateFile(
  folders: { folder: string; id: Id | null }[],
  path: string,
): UnreadableFile {
  const parts = path.split("/");
  let projectId: Id | null = null;
  if (parts[0] === "projects") {
    projectId = folders.find(({ folder }) => folder === parts[1])?.id ?? null;
    parts.splice(0, 2);
  }
  const kind = FOLDER_KINDS[parts[0] ?? ""];
  if (!kind) return { kind: "project", projectId, id: null };
  const stem = parts[1]?.replace(/\.json$/, "") ?? "";
  return { kind, projectId, id: ID.test(stem) ? stem : null };
}
