import { describe, expect, test } from "vitest";
import {
  checkDeletion,
  checkMoveToProject,
  createElement,
  expandSpec,
  findComponentUsage,
  pageHost,
  planMoveToWorkspace,
} from "./index.ts";
import {
  component,
  container,
  OTHER,
  PROJECT,
  page,
  ref,
  workspace,
} from "./test-fixtures.ts";

const leaf = (owner: string | null, id: string) =>
  component(owner, id, { root: createElement("Text") });

const bundle = (owner: string | null, id: string, inner: string) =>
  component(owner, id, { root: container("inner"), inner: ref(inner) });

function unresolvedOnPage(
  components: ReturnType<typeof leaf>[],
  componentId: string,
) {
  const home = page("home", { root: container("x"), x: ref(componentId) });
  const library = workspace(components, [home]);
  return expandSpec(library, pageHost(home, PROJECT)).unresolved;
}

describe("컴포넌트의 소속", () => {
  test("다른 프로젝트의 컴포넌트를 거절한다", () => {
    expect(unresolvedOnPage([leaf(OTHER, "a")], "a")).toMatchObject([
      { reason: "otherProject", path: "x" },
    ]);
  });

  test("워크스페이스 컴포넌트가 프로젝트 컴포넌트를 담으면 거절한다", () => {
    const components = [bundle(null, "w", "p"), leaf(PROJECT, "p")];

    expect(unresolvedOnPage(components, "w")).toMatchObject([
      { reason: "projectInWorkspace", path: "x/inner" },
    ]);
  });

  test("워크스페이스와 지금 프로젝트의 id가 겹치면 열지 않고 두 곳을 알린다", () => {
    const components = [leaf(null, "a"), leaf(PROJECT, "a")];

    expect(unresolvedOnPage(components, "a")).toMatchObject([
      { reason: "duplicateId", owners: [null, PROJECT] },
    ]);
  });

  test("함께 옮길 목록은 안에 든 것부터다", () => {
    const library = workspace([
      bundle(PROJECT, "outer", "middle"),
      bundle(PROJECT, "middle", "inner"),
      leaf(PROJECT, "inner"),
    ]);

    expect(
      planMoveToWorkspace(library, { projectId: PROJECT, id: "outer" }),
    ).toEqual({ ok: true, ids: ["inner", "middle", "outer"] });
  });

  test("다른 프로젝트에 같은 id가 있으면 워크스페이스로 옮기지 못한다", () => {
    const library = workspace([leaf(PROJECT, "a"), leaf(OTHER, "a")]);

    expect(
      planMoveToWorkspace(library, { projectId: PROJECT, id: "a" }),
    ).toEqual({ ok: false, reason: "duplicateId", ids: ["a"] });
  });

  test("다른 프로젝트가 쓰거나 다른 워크스페이스 컴포넌트에 든 것은 못 옮긴다", () => {
    const home = page("home", { root: container("x"), x: ref("a") });
    const library = workspace([leaf(null, "a"), bundle(null, "w", "a")]);
    library.projects[1].pages = [home];

    expect(checkMoveToProject(library, "a", PROJECT)).toEqual({
      ok: false,
      blockers: [
        { reason: "usedByOtherProjects", projectIds: [OTHER] },
        { reason: "containedInWorkspaceComponents", componentIds: ["w"] },
      ],
    });
  });

  test("아무 데서도 쓰지 않으면 옮길 수 있고 같은 id가 있으면 못 옮긴다", () => {
    expect(
      checkMoveToProject(workspace([leaf(null, "a")]), "a", PROJECT),
    ).toEqual({ ok: true });
    expect(
      checkMoveToProject(
        workspace([leaf(null, "a"), leaf(OTHER, "a")]),
        "a",
        PROJECT,
      ),
    ).toEqual({
      ok: false,
      blockers: [{ reason: "duplicateId", projectIds: [OTHER] }],
    });
  });

  test("묶음을 거쳐 쓰는 페이지까지 프로젝트별로 센다", () => {
    const home = page("home", { root: container("x"), x: ref("outer") });
    const library = workspace(
      [
        leaf(null, "a"),
        bundle(null, "middle", "a"),
        bundle(PROJECT, "outer", "middle"),
      ],
      [home],
    );

    expect(
      findComponentUsage(library, { projectId: null, id: "a" }),
    ).toMatchObject({
      workspaceComponentIds: ["middle"],
      projects: [
        { projectId: PROJECT, pageIds: ["home"], componentIds: ["outer"] },
      ],
    });
  });

  test("읽지 못한 파일이 있으면 워크스페이스 컴포넌트를 지울 수 없다", () => {
    const library = workspace([leaf(null, "a")]);
    library.unreadable = [{ kind: "page", projectId: OTHER, id: "broken" }];
    const target = { kind: "component", projectId: null, id: "a" } as const;

    expect(checkDeletion(library, target)).toMatchObject({
      ok: false,
      reason: "unreadableFiles",
    });
  });
});
