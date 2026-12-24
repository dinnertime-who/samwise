import type {
  ComponentDocument,
  Id,
  PageDocument,
  ProjectContents,
  RoleDocument,
  ScenarioDocument,
  UnreadableFile,
  WorkspaceContents,
} from "../../../shared/ui-spec/index.ts";
import { refKey } from "../lib/ref-key.ts";
import type { EditorState, Loaded } from "./editing/index.ts";
import type { DocumentFileKind, Problem, Session } from "./session.ts";

const KINDS: Record<string, UnreadableFile["kind"]> = {
  components: "component",
  pages: "page",
  roles: "role",
  scenarios: "scenario",
};

const ID = /^[a-z0-9]{1,64}$/;

/** `components/x.json`이나 `projects/<폴더>/pages/x.json` 같은 문제의 위치를 나눈다. */
function fromPath(
  path: string,
  idOfFolder: (folder: string) => Id | null,
): UnreadableFile {
  const parts = path.split("/");
  let projectId: Id | null = null;
  if (parts[0] === "projects") {
    projectId = parts[1] ? idOfFolder(parts[1]) : null;
    parts.splice(0, 2);
  }
  const kind = KINDS[parts[0] ?? ""];
  if (!kind) return { kind: "project", projectId, id: null };
  const stem = parts[1]?.replace(/\.json$/, "") ?? "";
  return { kind, projectId, id: ID.test(stem) ? stem : null };
}

function unreadableOf(
  session: Session,
  problem: Problem,
): UnreadableFile | null {
  if (problem.type === "file") {
    return fromPath(
      problem.path,
      (folder) =>
        session.entries.find((entry) => entry.folder === folder)?.id ?? null,
    );
  }
  const { ref } = problem;
  if (ref.kind === "workspace") return null;
  return {
    kind: ref.kind,
    projectId: ref.projectId,
    id: "id" in ref ? ref.id : null,
  };
}

/** 연 문서는 파일의 내용 대신 고치는 중인 내용을 쓴다. */
function withDraft(
  session: Session,
  editing: EditorState | null,
): Map<string, Loaded<DocumentFileKind>> {
  const documents = new Map(session.documents);
  if (editing?.phase !== "editing") return documents;
  const { ref, draft, base } = editing;
  if (ref.kind === "workspace" || ref.kind === "project") return documents;
  documents.set(refKey(ref), {
    ref,
    hash: base.hash ?? "",
    modifiedAt: documents.get(refKey(ref))?.modifiedAt ?? 0,
    document: draft.document as Loaded<DocumentFileKind>["document"],
  });
  return documents;
}

function openProjects(session: Session): Map<Id, ProjectContents> {
  const projects = new Map<Id, ProjectContents>();
  for (const { id, problem } of session.projects) {
    const file = id && !problem ? session.projectFiles.get(id) : undefined;
    if (!id || !file) continue;
    const { inspectionUrl } = file.document;
    projects.set(id, {
      id,
      ...(inspectionUrl !== undefined && { inspectionUrl }),
      pages: [],
      roles: [],
      scenarios: [],
    });
  }
  return projects;
}

function place(
  contents: WorkspaceContents,
  projects: Map<Id, ProjectContents>,
  { ref, document }: Loaded<DocumentFileKind>,
): void {
  if (ref.kind === "component") {
    contents.components.push({
      owner: ref.projectId,
      document: document as ComponentDocument,
    });
  } else if (ref.kind === "page") {
    projects.get(ref.projectId)?.pages.push(document as PageDocument);
  } else if (ref.kind === "role") {
    projects.get(ref.projectId)?.roles.push(document as RoleDocument);
  } else if (ref.kind === "scenario") {
    projects.get(ref.projectId)?.scenarios.push(document as ScenarioDocument);
  }
}

function build(
  session: Session,
  editing: EditorState | null,
): WorkspaceContents {
  const projects = openProjects(session);
  const contents: WorkspaceContents = {
    projects: [...projects.values()],
    components: [],
    unreadable: [],
  };
  const documents = withDraft(session, editing);
  for (const loaded of documents.values()) place(contents, projects, loaded);
  for (const problem of session.problems) {
    const file = unreadableOf(session, problem);
    const shown =
      problem.type === "format" && documents.has(refKey(problem.ref));
    if (file && !shown) contents.unreadable.push(file);
  }
  return contents;
}

interface Cache {
  draft: unknown;
  contents: WorkspaceContents;
}

const cache = new WeakMap<Session, Cache>();

/** 같은 입력이면 같은 객체를 돌려준다. 저장 상태만 바뀐 것은 같은 입력이다. */
export function contentsOf(
  session: Session,
  editing: EditorState | null,
): WorkspaceContents {
  const draft = editing?.phase === "editing" ? editing.draft : null;
  const hit = cache.get(session);
  if (hit && hit.draft === draft) return hit.contents;
  const contents = build(session, editing);
  cache.set(session, { draft, contents });
  return contents;
}

export interface DuplicateComponent {
  id: Id;
  workspaceName: string;
  projectName: string;
}

/** 워크스페이스와 지금 프로젝트에서 id가 겹쳐 열 수 없는 컴포넌트. */
export function duplicateComponents(session: Session): DuplicateComponent[] {
  if (!session.projectId) return [];
  const found: DuplicateComponent[] = [];
  for (const { ref, document } of session.documents.values()) {
    if (ref.kind !== "component" || ref.projectId !== null) continue;
    const other = session.documents.get(
      refKey({ kind: "component", projectId: session.projectId, id: ref.id }),
    );
    if (other) {
      found.push({
        id: ref.id,
        workspaceName: document.name,
        projectName: other.document.name,
      });
    }
  }
  return found;
}
