import { describe, expect, it } from "vitest";
import type {
  DesignElement,
  Match,
  Measured,
  MeasuredElements,
  MeasuredText,
  Rgba,
} from "../../src/shared/inspection/index.ts";
import { compare } from "./compare.ts";

const BLUE: Rgba = { r: 37, g: 99, b: 235, a: 1 };
const none = { topLeft: [0, 0], topRight: [0, 0] } as const;

function text(content: string, over: object = {}): MeasuredText {
  return {
    entered: false,
    content,
    isValue: null,
    box: { x: 10, y: 10, width: 40, height: 16 },
    truncated: false,
    fonts: ["Arial"],
    color: BLUE,
    fontSize: 14,
    fontWeight: 400,
    letterSpacing: 0,
    underline: false,
    ...over,
  } as MeasuredText;
}

function measured(box: number[], over: Partial<Measured> = {}): Measured {
  const [x = 0, y = 0, width = 100, height = 20] = box;
  const corner: [number, number] = [0, 0];
  return {
    box: { x, y, width, height },
    text: null,
    background: null,
    borders: { top: null, right: null, bottom: null, left: null },
    radius: {
      ...none,
      topLeft: corner,
      topRight: corner,
      bottomRight: corner,
      bottomLeft: corner,
    },
    shadows: [],
    opacity: 1,
    filters: [],
    transforms: [],
    pseudoElement: false,
    covered: false,
    ...over,
  };
}

const base = (path: string, children: string[] = []) => ({
  path,
  mark: null,
  children,
});

const column = (
  path: string,
  children: string[],
  over: Partial<DesignElement> = {},
): DesignElement =>
  ({
    ...base(path, children),
    type: "Container",
    direction: "vertical",
    ...over,
  }) as DesignElement;

const label = (
  path: string,
  over: Partial<DesignElement> = {},
): DesignElement =>
  ({ ...base(path), type: "Text", text: path, ...over }) as DesignElement;

const found = (elements: DesignElement[]): Match[] =>
  elements.map(({ path }, target) => ({
    path,
    status: "found",
    by: "samwiseId",
    target,
  }));

function run(
  elements: DesignElement[],
  design: MeasuredElements,
  actual: MeasuredElements,
  matches = found(elements),
) {
  return compare({ elements, matches, design, actual, unstable: false });
}

const properties = (result: ReturnType<typeof run>) =>
  result.failures.map((failure) =>
    failure.kind === "valueMismatch"
      ? `${failure.path}.${failure.property}`
      : failure.kind,
  );

describe("값 비교", () => {
  const one = [label("a")];
  const wanted = { a: measured([0, 0, 100, 20], { text: text("a") }) };

  it("위치와 크기는 1px까지 같고, 넘으면 설계와 실제 값을 함께 알린다", () => {
    const near = { a: measured([1, 1, 101, 19], { text: text("a") }) };
    expect(run(one, wanted, near).failures).toEqual([]);
    const far = { a: measured([0, 0, 100, 22], { text: text("a") }) };
    expect(run(one, wanted, far).failures).toEqual([
      {
        kind: "valueMismatch",
        path: "a",
        property: "height",
        design: 20,
        actual: 22,
      },
    ]);
  });

  it("색과 글자 간격은 조금만 달라도 실패다", () => {
    const changed = text("a", {
      color: { ...BLUE, b: 234 },
      letterSpacing: 0.1,
    });
    const result = run(one, wanted, {
      a: measured([0, 0, 100, 20], { text: changed }),
    });
    expect(properties(result)).toEqual(["a.color", "a.letterSpacing"]);
  });

  it("글자가 요소와 함께 움직인 것은 글자 위치의 차이가 아니다", () => {
    const moved = text("a", { box: { x: 30, y: 10, width: 40, height: 16 } });
    const result = run(one, wanted, {
      a: measured([20, 0, 100, 20], { text: moved }),
    });
    expect(properties(result)).toEqual(["a.x"]);
  });

  it("텍스트의 배경은 비교하지 않고 컨테이너의 배경은 비교한다", () => {
    const elements = [column("root", ["a"]), label("a")];
    const design = { root: measured([0, 0]), a: measured([0, 0]) };
    const actual = {
      root: measured([0, 0], { background: BLUE }),
      a: measured([0, 0], { background: BLUE }),
    };
    expect(properties(run(elements, design, actual))).toEqual([
      "root.background",
    ]);
  });

  it("변하는 글자는 글자 내용을 보지 않고 실제에서만 잘리면 실패다", () => {
    const elements = [label("a", { mark: "dynamicText" })];
    const other = text("다른 글자", { truncated: true });
    const result = run(elements, wanted, {
      a: measured([0, 0, 100, 20], { text: other }),
    });
    expect(properties(result)).toEqual(["a.truncated"]);
  });

  it("비밀번호에 값이 있으면 색과 크기만 보고 값이 있다는 것은 같아야 한다", () => {
    const entered: MeasuredText = {
      entered: true,
      color: BLUE,
      fontSize: 14,
      fontWeight: 400,
      letterSpacing: 0,
      underline: false,
    };
    const elements = [label("a")];
    const filled = { a: measured([0, 0], { text: entered }) };
    expect(run(elements, filled, filled).failures).toEqual([]);
    const empty = { a: measured([0, 0], { text: text("비밀번호") }) };
    expect(run(elements, empty, filled).failures).toMatchObject([
      { property: "content", design: "비밀번호", actual: null },
    ]);
  });
});

describe("변하는 목록", () => {
  // root ─ head, list(row), foot(footText), 옆 열 side
  const elements = [
    column("root", ["main", "side"], { direction: "horizontal" }),
    column("main", ["list", "foot"]),
    column("list", ["row"], { mark: "dynamicList" }),
    label("row"),
    column("foot", ["footText"]),
    label("footText"),
    label("side"),
  ];
  const screen = (listHeight: number, gap: number): MeasuredElements => {
    const footY = listHeight + gap;
    return {
      root: measured([0, 0, 300, footY + 20]),
      main: measured([0, 0, 200, footY + 20]),
      list: measured([0, 0, 200, listHeight]),
      foot: measured([0, footY, 200, 20]),
      footText: measured([0, footY, 100, 20]),
      side: measured([200, 0, 100, 20]),
    };
  };
  const matches = found(elements).filter((match) => match.path !== "row");

  it("목록과 상위 컨테이너의 높이, 뒤 요소의 세로 위치는 길이를 따라 달라도 된다", () => {
    const result = run(elements, screen(100, 8), screen(400, 8), matches);
    // root의 높이도 목록을 담고 있어 보지 않는다.
    expect(result.failures).toEqual([]);
    expect(result.unchecked).toEqual([
      { path: "row", reason: "insideDynamicList" },
    ]);
  });

  it("뒤 요소는 바로 위 요소와의 간격을 본다", () => {
    const result = run(elements, screen(100, 8), screen(400, 24), matches);
    expect(result.failures).toEqual([
      {
        kind: "valueMismatch",
        path: "foot",
        property: "offsetY",
        design: 8,
        actual: 24,
        relativeTo: "list",
      },
    ]);
  });

  it("감싼 컨테이너를 찾지 못해도 그 안의 요소는 목록과의 간격으로 본다", () => {
    const without = matches.map((match) =>
      match.path === "foot"
        ? { path: "foot", status: "notFound", reason: "noMethod", count: 0 }
        : match,
    ) as Match[];
    const result = run(elements, screen(100, 8), screen(400, 8), without);
    expect(result.failures).toEqual([]);
    expect(result.unchecked).toContainEqual({
      path: "foot",
      reason: "noWayToFind",
    });
  });

  it("옆 열은 세로 위치를 그대로 본다", () => {
    const actual = screen(100, 8);
    actual.side = measured([200, 30, 100, 20]);
    const result = run(elements, screen(100, 8), actual, matches);
    expect(properties(result)).toEqual(["side.y"]);
  });
});

describe("비교 제외와 찾지 못한 요소", () => {
  it("비교 제외는 위치와 크기만 보고 안쪽은 검사하지 않는다", () => {
    const elements = [column("chart", ["a"], { mark: "excluded" }), label("a")];
    const result = run(
      elements,
      { chart: measured([0, 0, 100, 100]) },
      { chart: measured([0, 0, 100, 50], { background: BLUE, opacity: 0.5 }) },
      found([column("chart", [])]),
    );
    expect(properties(result)).toEqual(["chart.height"]);
    expect(result.unchecked).toEqual([{ path: "a", reason: "insideExcluded" }]);
  });

  const missing = (path: string): Match => ({
    path,
    status: "notFound",
    reason: "none",
    count: 0,
  });

  it.each([
    ["선택자 없는 컨테이너", column("a", []), false],
    ["선택자 없는 비교 제외", column("a", [], { mark: "excluded" }), false],
    ["선택자를 지정한 컨테이너", column("a", [], { selector: ".a" }), true],
    ["변하는 목록", column("a", [], { mark: "dynamicList" }), true],
    ["텍스트", label("a"), true],
  ])("%s를 찾지 못함", (_, element, fails) => {
    const result = run([element], {}, {}, [missing("a")]);
    expect(properties(result)).toEqual(fails ? ["elementNotFound"] : []);
    expect(result.unchecked).toHaveLength(fails ? 0 : 1);
  });

  it("설계 요소 둘이 실제 요소 하나를 가리키면 실패다", () => {
    const elements = [label("a"), label("b")];
    const matches = found(elements).map((match) => ({ ...match, target: 0 }));
    const result = run(elements, {}, {}, matches);
    expect(result.failures).toEqual([
      { kind: "sameElement", paths: ["a", "b"] },
    ]);
  });
});
