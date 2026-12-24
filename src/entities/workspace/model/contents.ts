import {
  assembleContents,
  type ContentsSource,
  type DocumentRef,
  type Id,
  locateFile,
  type UnreadableFile,
  type WorkspaceContents,
} from "../../../shared/ui-spec/index.ts";
import { problemText } from "../lib/error-text.ts";
import { refKey } from "../lib/ref-key.ts";
import type { EditorState, Loaded } from "./editing/index.ts";
import type { DocumentFileKind, Problem, Session } from "./session.ts";

function unreadableOf(
  session: Session,
  problem: Problem,
): UnreadableFile | null {
  if (problem.type === "file") return locateFile(session.entries, problem.path);
  const { ref } = problem;
  if (ref.kind === "workspace") return null;
  return {
    kind: ref.kind,
    projectId: ref.projectId,
    id: "id" in ref ? ref.id : null,
  };
}

type ContentsDocument =
  ContentsSource["documents"] extends Iterable<infer Item>
    ? Item extends { document: infer Document }
      ? Document
      : never
    : never;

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

function openProjects(session: Session) {
  return session.projects.flatMap(({ id, problem }) => {
    const file = id && !problem ? session.projectFiles.get(id) : undefined;
    if (!id || !file) return [];
    const { inspectionUrl } = file.document;
    return [{ id, inspectionUrl }];
  });
}

function build(
  session: Session,
  editing: EditorState | null,
): WorkspaceContents {
  const documents = withDraft(session, editing);
  const unreadable = session.problems.flatMap((problem) => {
    const file = unreadableOf(session, problem);
    const shown =
      problem.type === "format" && documents.has(refKey(problem.ref));
    return file && !shown ? [file] : [];
  });
  return assembleContents({
    projects: openProjects(session),
    documents: [...documents.values()].map(({ ref, document }) => ({
      ref: ref as DocumentRef,
      document: document as ContentsDocument,
    })),
    unreadable,
  });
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

/** 읽지 못한 파일의 종류, 소속과 보여줄 이유. */
export interface BrokenFile {
  file: UnreadableFile;
  where: string;
  why: string;
}

export function brokenFiles(session: Session): BrokenFile[] {
  return session.problems.flatMap((problem) => {
    const file = unreadableOf(session, problem);
    return file ? [{ file, ...problemText(problem) }] : [];
  });
}
