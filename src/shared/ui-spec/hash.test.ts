import { describe, expect, test } from "vitest";
import {
  createConnection,
  createElement,
  createScenario,
  createStep,
  type HashFont,
  scenarioHash,
  type WorkspaceContents,
} from "./index.ts";
import {
  component,
  container,
  PROJECT,
  page,
  ref,
  text,
  workspace,
} from "./test-fixtures.ts";

function fixture(): WorkspaceContents {
  const card = component(PROJECT, "card", {
    root: container("title"),
    title: text("제목"),
  });
  const home = page("home", { root: container("card"), card: ref("card") });
  const step = { ...createStep("home"), id: "s1" };
  const scenario = {
    ...createScenario({ name: "홈" }),
    id: "flow",
    startStepId: "s1",
    roleId: "admin",
    inspectionUrl: "localhost:3000",
    steps: [step],
    connections: [createConnection("s1", "s1")],
  };
  const contents = workspace([card], [home]);
  contents.projects[0].scenarios = [scenario];
  contents.projects[0].roles = [
    {
      formatVersion: 2,
      id: "admin",
      name: "관리자",
      accountName: "a@b.c",
    },
  ];
  return contents;
}

const fontFile = (hash: string, weight = 400, family = "sans-serif") => ({
  family,
  weightMin: weight,
  weightMax: weight,
  italic: false,
  hash,
});

const hash = (
  contents: WorkspaceContents,
  fonts: HashFont[] = [fontFile("regular"), fontFile("bold", 700)],
) => scenarioHash(contents, { projectId: PROJECT, scenarioId: "flow", fonts });

/** 객체의 키 순서를 모두 거꾸로 한다. */
const reversed = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(reversed);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .reverse()
      .map(([key, child]) => [key, reversed(child)]),
  );
};

type Change = (contents: WorkspaceContents) => void;

const changed = (change: Change) => {
  const contents = fixture();
  const before = hash(contents);
  change(contents);
  return hash(contents) !== before;
};

describe("오래된 결과를 가리는 해시", () => {
  const base = fixture();

  test("JSON의 키 순서만 다르면 그대로다", () => {
    expect(hash(reversed(base) as WorkspaceContents)).toBe(hash(base));
  });

  test.each<[string, Change]>([
    ["위치", (c) => (c.projects[0].pages[0].position = { x: 9, y: 9 })],
    [
      "단계 위치",
      (c) => (c.projects[0].scenarios[0].steps[0].position = { x: 9, y: 9 }),
    ],
    ["이름", (c) => (c.projects[0].pages[0].name = "새 이름")],
    ["요소 이름", (c) => (c.components[0].document.elementNames.title = "t")],
    ["분류", (c) => (c.components[0].document.category = "새 분류")],
    ["소속", (c) => (c.components[0].owner = null)],
  ])("%s만 바꾸면 그대로다", (_, change) => {
    expect(changed(change)).toBe(false);
  });

  test.each<[string, Change]>([
    [
      "컴포넌트의 값",
      (c) => (c.components[0].document.spec.elements.title = text("다른")),
    ],
    ["계정", (c) => (c.projects[0].roles[0].accountName = "x@y.z")],
    ["검수 주소", (c) => (c.projects[0].scenarios[0].inspectionUrl = "a.com")],
    ["URL 경로", (c) => (c.projects[0].pages[0].path = "/home")],
    [
      "기대 결과",
      (c) =>
        c.projects[0].scenarios[0].steps[0].expectations.push({
          type: "visible",
          target: "card",
        }),
    ],
    [
      "요소 추가",
      (c) => {
        const { elements } = c.components[0].document.spec;
        elements.root = container("title", "more");
        elements.more = createElement("Button");
      },
    ],
  ])("%s을 바꾸면 달라진다", (_, change) => {
    expect(changed(change)).toBe(true);
  });

  const regular = fontFile("regular");
  const bold = fontFile("bold", 700);

  test.each<[string, HashFont[]]>([
    ["파일 하나가 바뀌면", [regular, fontFile("other", 700)]],
    ["파일을 더하면", [regular, bold, fontFile("black", 900)]],
    ["파일을 빼면", [regular]],
    ["같은 파일의 굵기가 다르면", [regular, fontFile("bold", 800)]],
    ["같은 파일이 기울임이면", [regular, { ...bold, italic: true }]],
  ])("쓰는 글꼴의 %s 달라진다", (_, fonts) => {
    expect(hash(base, fonts)).not.toBe(hash(base));
  });

  test("파일이 없던 글꼴에 파일을 더하면 달라진다", () => {
    expect(hash(base, [regular])).not.toBe(hash(base, []));
  });

  test("글꼴 파일의 순서, 그 밖의 값, 쓰지 않는 글꼴은 넣지 않는다", () => {
    const withAddress = { ...bold, fileName: "b.ttf", url: "x", path: "/tmp" };
    const unused = fontFile("unused", 400, "unused");
    expect(hash(base, [withAddress, unused, regular])).toBe(hash(base));
  });
});
