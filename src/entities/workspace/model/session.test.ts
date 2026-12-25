import { describe, expect, test } from "vitest";
import type {
  OpenedWorkspace,
  SpecFile,
  SpecRef,
} from "../../../shared/api/index.ts";
import {
  type AnyDocument,
  createComponent,
  createPage,
  createProject,
  createWorkspace,
  serializeDocument,
} from "../../../shared/ui-spec/index.ts";
import { contentsOf, duplicateComponents } from "./contents.ts";
import type { EditorState } from "./editing/index.ts";
import {
  applyChanges,
  applyLoaded,
  buildSession,
  deriveSession,
  type Session,
} from "./session.ts";

function file(ref: SpecRef, document: AnyDocument | string): SpecFile {
  const text =
    typeof document === "string" ? document : serializeDocument(document);
  return { ref, hash: `hash:${text.length}`, modifiedAt: 1, text };
}

const project = createProject("관리자 웹");
const page = createPage({ name: "로그인" });
const button = createComponent({ name: "버튼", category: "", type: "Button" });
const pageRef: SpecRef = { kind: "page", projectId: project.id, id: page.id };
const shared: SpecRef = { kind: "component", projectId: null, id: button.id };
const own: SpecRef = {
  kind: "component",
  projectId: project.id,
  id: button.id,
};

function opened(extra: Partial<OpenedWorkspace> = {}): OpenedWorkspace {
  return {
    path: "/work/spec",
    workspace: file({ kind: "workspace" }, createWorkspace("회사 명세")),
    projects: [{ folder: "admin", id: project.id }],
    files: [
      file({ kind: "project", projectId: project.id }, project),
      file(pageRef, page),
    ],
    problems: [],
    ...extra,
  };
}

function open(extra?: Partial<OpenedWorkspace>): Session {
  const built = buildSession(opened(extra));
  if (!built.ok) throw new Error(built.error.message);
  return deriveSession({ ...built.session, projectId: project.id });
}

describe("buildSession", () => {
  test("형식에 어긋난 파일은 빼고 틀린 위치를 남긴다", () => {
    const session = open({
      files: [
        file({ kind: "project", projectId: project.id }, project),
        file(pageRef, `{"formatVersion":1,"id":"${page.id}","name":3}`),
      ],
    });

    expect(session.documents.size).toBe(0);
    expect(session.projects[0]?.pageCount).toBe(0);
    expect(session.problems).toMatchObject([
      { type: "format", ref: pageRef, projectFolder: "admin" },
    ]);
    expect(contentsOf(session, null).unreadable).toEqual([
      { kind: "page", projectId: project.id, id: page.id },
    ]);
  });

  test("형식에 어긋난 project.json의 프로젝트는 열 수 없다", () => {
    const session = open({
      files: [
        file(
          { kind: "project", projectId: project.id },
          `{"formatVersion":1,"id":"${project.id}"}`,
        ),
      ],
    });

    expect(session.projects[0]).toMatchObject({
      name: "admin",
      problem: { type: "format" },
    });
    expect(contentsOf(session, null).projects).toEqual([]);
  });

  test("형식에 어긋난 workspace.samwise은 열지 않는다", () => {
    const built = buildSession(
      opened({
        workspace: file({ kind: "workspace" }, '{"formatVersion":1,"id":"w1"}'),
      }),
    );

    expect(built).toMatchObject({
      ok: false,
      error: { code: "workspaceBroken" },
      issues: [{ path: "name" }],
    });
  });

  test("겹친 프로젝트 id의 폴더는 둘 다 이유와 함께 남는다", () => {
    const session = open({
      projects: ["admin", "copy"].map((folder) => ({ folder, id: project.id })),
      files: [],
      problems: ["admin", "copy"].map((folder) => ({
        path: `projects/${folder}/project.json`,
        reason: "duplicateProjectId" as const,
        projectFolder: folder,
      })),
    });

    expect(
      session.projects.map(({ name, problem }) => [name, Boolean(problem)]),
    ).toEqual([
      ["admin", true],
      ["copy", true],
    ]);
  });

  test("폴더 단위의 문제도 읽지 못한 파일로 센다", () => {
    const session = open({
      problems: [
        {
          path: "projects/admin/pages",
          reason: "symlink",
          projectFolder: "admin",
        },
        {
          path: "components/Bad.json",
          reason: "invalidId",
          projectFolder: null,
        },
      ],
    });

    expect(contentsOf(session, null).unreadable).toEqual([
      { kind: "page", projectId: project.id, id: null },
      { kind: "component", projectId: null, id: null },
    ]);
  });

  test("워크스페이스와 프로젝트에 같은 id의 컴포넌트가 있으면 둘 다 담는다", () => {
    const session = open({
      files: [
        file({ kind: "project", projectId: project.id }, project),
        file(shared, button),
        file(own, { ...button, name: "복사한 버튼" }),
      ],
    });

    expect(
      contentsOf(session, null).components.map(({ owner }) => owner),
    ).toEqual([null, project.id]);
    expect(duplicateComponents(session)).toEqual([
      { id: button.id, workspaceName: "버튼", projectName: "복사한 버튼" },
    ]);
  });
});

test("밖에서 깨진 파일은 빠지고, 고치면 돌아오고, 지우면 사라진다", () => {
  const broken = applyChanges(open(), [file(pageRef, "{")], []);
  const fixed = applyChanges(
    broken,
    [file(pageRef, { ...page, name: "새 로그인" })],
    [],
  );
  const removed = applyChanges(fixed, [], [pageRef]);

  expect(contentsOf(broken, null).projects[0]?.pages).toEqual([]);
  expect(broken.problems).toHaveLength(1);
  expect(contentsOf(fixed, null).projects[0]?.pages[0]?.name).toBe("새 로그인");
  expect(fixed.problems).toEqual([]);
  expect(contentsOf(removed, null).projects[0]?.pages).toEqual([]);
});

test("우리가 저장해 고친 파일의 문제는 사라진다", () => {
  const session = open({
    files: [file({ kind: "project", projectId: project.id }, project)],
    problems: [
      {
        path: `projects/admin/pages/${page.id}.json`,
        reason: "invalidJson",
        projectFolder: "admin",
      },
    ],
  });

  const saved = applyLoaded(session, {
    ref: pageRef,
    hash: "h",
    modifiedAt: 1,
    document: page,
  });

  expect(saved.problems).toEqual([]);
});

test("연 문서는 고치는 중인 내용을 쓰고, 같은 입력에는 같은 객체를 준다", () => {
  const session = open();
  const draft = { ...page, name: "고치는 중" };
  const editing: EditorState = {
    phase: "editing",
    session: 1,
    ref: pageRef,
    draft: { document: draft, text: serializeDocument(draft) },
    base: { hash: "h", text: serializeDocument(page) },
    past: [],
    future: [],
    coalesceKey: null,
    save: { type: "waiting" },
    lastReadId: 0,
  };

  const contents = contentsOf(session, editing);

  expect(contents.projects[0]?.pages).toEqual([draft]);
  expect(contentsOf(session, { ...editing, save: { type: "saved" } })).toBe(
    contents,
  );
});
