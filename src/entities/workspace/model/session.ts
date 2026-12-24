import type {
  AppError,
  FileProblem,
  OpenedWorkspace,
  ProjectEntry,
  SpecFile,
  SpecRef,
} from "../../../shared/api/index.ts";
import {
  type DocumentKind,
  type Id,
  type ParseIssue,
  parseDocument,
  type UnreadableFile,
} from "../../../shared/ui-spec/index.ts";
import { type RefKey, refKey } from "../lib/ref-key.ts";
import type { Loaded } from "./editing/index.ts";

export type DocumentFileKind = "component" | "page" | "role" | "scenario";

/** Rust가 열지 못했거나, 열었지만 형식 검사에 걸린 파일. */
export type Problem =
  | ({ type: "file" } & FileProblem)
  | {
      type: "format";
      ref: SpecRef;
      reason: "invalidJson" | "newerFormat" | "invalidDocument";
      issues: ParseIssue[];
      projectFolder: string | null;
    };

export type FormatProblem = Extract<Problem, { type: "format" }>;

export interface ProjectItem {
  folder: string;
  /** `project.json`을 읽지 못했으면 null. */
  id: Id | null;
  /** 이름을 읽지 못하면 폴더 이름이다. */
  name: string;
  /** 있으면 열 수 없다. */
  problem?: Problem;
  pageCount: number;
  scenarioCount: number;
}

/** 디스크에서 읽은 것. `Session`의 나머지는 여기서 계산한다. */
export interface SessionSource {
  path: string;
  workspace: Loaded<"workspace">;
  entries: ProjectEntry[];
  projectFiles: ReadonlyMap<Id, Loaded<"project">>;
  documents: ReadonlyMap<RefKey, Loaded<DocumentFileKind>>;
  fileProblems: FileProblem[];
  formatProblems: ReadonlyMap<RefKey, FormatProblem>;
  /** 지금 연 프로젝트 */
  projectId: Id | null;
}

export interface Session extends SessionSource {
  projects: ProjectItem[];
  problems: Problem[];
}

export type SessionResult =
  | { ok: true; session: Session }
  | { ok: false; error: AppError; issues: ParseIssue[] };

const KINDS: Record<string, UnreadableFile["kind"]> = {
  components: "component",
  pages: "page",
  roles: "role",
  scenarios: "scenario",
};

const ID = /^[a-z0-9]{1,64}$/;

/** `components/x.json`이나 `projects/<폴더>/pages/x.json` 같은 문제의 위치를 나눈다. */
export function locate(entries: ProjectEntry[], path: string): UnreadableFile {
  const parts = path.split("/");
  let projectId: Id | null = null;
  if (parts[0] === "projects") {
    projectId = entries.find(({ folder }) => folder === parts[1])?.id ?? null;
    parts.splice(0, 2);
  }
  const kind = KINDS[parts[0] ?? ""];
  if (!kind) return { kind: "project", projectId, id: null };
  const stem = parts[1]?.replace(/\.json$/, "") ?? "";
  return { kind, projectId, id: ID.test(stem) ? stem : null };
}

/** `path`의 문제가 `ref`의 파일에 관한 것인지. */
function concerns(
  entries: ProjectEntry[],
  path: string,
  ref: SpecRef,
): boolean {
  if (ref.kind === "workspace") return false;
  const at = locate(entries, path);
  if (at.kind !== ref.kind || at.projectId !== ref.projectId) return false;
  return ref.kind === "project"
    ? path.endsWith("/project.json")
    : at.id === ref.id;
}

function problemOf(
  source: SessionSource,
  { folder, id }: ProjectEntry,
): Problem | undefined {
  const manifest = `projects/${folder}/project.json`;
  const found = source.fileProblems.find(
    ({ path }) => path === manifest || path === `projects/${folder}`,
  );
  if (found) return { type: "file", ...found };
  return id === null
    ? undefined
    : source.formatProblems.get(refKey({ kind: "project", projectId: id }));
}

function countOf(
  source: SessionSource,
  kind: "page" | "scenario",
  projectId: Id | null,
): number {
  let count = 0;
  for (const { ref } of source.documents.values()) {
    if (ref.kind === kind && ref.projectId === projectId) count += 1;
  }
  return count;
}

function listProjects(source: SessionSource): ProjectItem[] {
  return source.entries.map((entry) => {
    const { folder, id } = entry;
    const problem = problemOf(source, entry);
    // 겹친 id의 폴더들은 서로의 내용을 가리키지 않는다.
    const file =
      id === null || problem ? undefined : source.projectFiles.get(id);
    return {
      folder,
      id,
      name: file?.document.name ?? folder,
      problem,
      pageCount: file ? countOf(source, "page", id) : 0,
      scenarioCount: file ? countOf(source, "scenario", id) : 0,
    };
  });
}

export function deriveSession(source: SessionSource): Session {
  return {
    ...source,
    projects: listProjects(source),
    problems: [
      ...source.fileProblems.map((problem) => ({
        type: "file" as const,
        ...problem,
      })),
      ...source.formatProblems.values(),
    ],
  };
}

export function findOpenable(
  session: Session,
  projectId: Id | null,
): (ProjectItem & { id: Id }) | undefined {
  return session.projects.find(
    (project): project is ProjectItem & { id: Id } =>
      project.id !== null && !project.problem && project.id === projectId,
  );
}

/** `wanted`를 열 수 없으면 처음 열 수 있는 프로젝트다. */
export function pickProject(session: Session, wanted: Id | null): Id | null {
  const found =
    findOpenable(session, wanted) ??
    session.projects.find((project) => project.id && !project.problem);
  return found?.id ?? null;
}

function folderOf(source: SessionSource, ref: SpecRef): string | null {
  if (!("projectId" in ref) || ref.projectId === null) return null;
  const entry = source.entries.find(({ id }) => id === ref.projectId);
  return entry?.folder ?? null;
}

interface Draft extends SessionSource {
  projectFiles: Map<Id, Loaded<"project">>;
  documents: Map<RefKey, Loaded<DocumentFileKind>>;
  formatProblems: Map<RefKey, FormatProblem>;
}

function draftOf(source: SessionSource): Draft {
  return {
    ...source,
    projectFiles: new Map(source.projectFiles),
    documents: new Map(source.documents),
    formatProblems: new Map(source.formatProblems),
  };
}

/** 저장했거나 읽은 내용을 담는다. */
function put(draft: Draft, loaded: Loaded): void {
  const { ref } = loaded;
  draft.formatProblems.delete(refKey(ref));
  // 우리가 저장해 고친 파일은 다시 읽으라는 알림이 오지 않는다.
  draft.fileProblems = draft.fileProblems.filter(
    ({ path }) => !concerns(draft.entries, path, ref),
  );
  if (ref.kind === "workspace") {
    draft.workspace = loaded as Loaded<"workspace">;
  } else if (ref.kind === "project") {
    draft.projectFiles.set(ref.projectId, loaded as Loaded<"project">);
  } else {
    draft.documents.set(refKey(ref), loaded as Loaded<DocumentFileKind>);
  }
}

function drop(draft: Draft, ref: SpecRef): void {
  draft.formatProblems.delete(refKey(ref));
  draft.documents.delete(refKey(ref));
  if (ref.kind === "project") draft.projectFiles.delete(ref.projectId);
}

/** 형식에 어긋난 파일은 문서에서 빼고 이유를 남긴다. */
function read(draft: Draft, file: SpecFile): void {
  const { ref, hash, modifiedAt, text } = file;
  const kind: DocumentKind = ref.kind;
  const parsed = parseDocument(kind, text);
  if (parsed.ok) {
    put(draft, { ref, hash, modifiedAt, document: parsed.document });
    return;
  }
  // `samwise.json`은 직전에 읽은 내용을 남긴다. 처음 열 때는 `buildSession`이 거절한다.
  if (ref.kind !== "workspace") drop(draft, ref);
  draft.formatProblems.set(refKey(ref), {
    type: "format",
    ref,
    reason: parsed.reason,
    issues: parsed.issues,
    projectFolder: folderOf(draft, ref),
  });
}

export function applyLoaded(session: Session, loaded: Loaded): Session {
  const draft = draftOf(session);
  put(draft, loaded);
  return deriveSession(draft);
}

export function applyChanges(
  session: Session,
  changed: SpecFile[],
  removed: SpecRef[],
): Session {
  const draft = draftOf(session);
  for (const ref of removed) drop(draft, ref);
  for (const file of changed) read(draft, file);
  return deriveSession(draft);
}

export function buildSession(opened: OpenedWorkspace): SessionResult {
  const { ref, hash, modifiedAt, text } = opened.workspace;
  const parsed = parseDocument("workspace", text);
  if (!parsed.ok) {
    const newer = parsed.reason === "newerFormat";
    return {
      ok: false,
      error: {
        code: newer ? "newerFormat" : "workspaceBroken",
        message: "samwise.json을 열 수 없습니다",
        // 틀린 위치는 `issues`가 알린다. JSON 자체가 깨진 것만 이유를 붙인다.
        ...(parsed.reason === "invalidJson" && { reason: "invalidJson" }),
      },
      issues: parsed.issues,
    };
  }
  const draft: Draft = {
    path: opened.path,
    workspace: { ref, hash, modifiedAt, document: parsed.document },
    entries: opened.projects,
    projectFiles: new Map(),
    documents: new Map(),
    fileProblems: opened.problems,
    formatProblems: new Map(),
    projectId: null,
  };
  for (const file of opened.files) read(draft, file);
  return { ok: true, session: deriveSession(draft) };
}
