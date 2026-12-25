import { describe, expect, test } from "vitest";
import {
  createElement,
  parseDocument,
  type SpecElement,
  serializeDocument,
} from "../../../shared/ui-spec/index.ts";
import {
  component,
  container,
  text,
} from "../../../shared/ui-spec/test-fixtures.ts";
import { alignElements, nudge, orderElements } from "./arrange.ts";
import type { Box } from "./box.ts";
import { copyElements, pasteElements } from "./clipboard.ts";
import { drawElement, insertDrawn, wrapRoot } from "./draw.ts";
import { groupElements, stackElements, ungroupElement } from "./group.ts";
import { setDirection } from "./stack.ts";
import { transferElements } from "./transfer.ts";

/** 자식을 저마다의 자리에 놓는 프레임 */
function free(size: [number, number], ...children: string[]) {
  const frame = container(...children);
  Object.assign(frame.props, {
    direction: "none",
    width: { mode: "fixed", value: size[0] },
    height: { mode: "fixed", value: size[1] },
  });
  return frame;
}

function rect(x: number, y: number, width = 40, height = 20): SpecElement {
  const element = createElement("Rectangle");
  Object.assign(element.props, {
    x,
    y,
    width: { mode: "fixed", value: width },
    height: { mode: "fixed", value: height },
  });
  return element;
}

const BOXES: Record<string, Box> = {
  root: { x: 0, y: 0, width: 300, height: 200 },
  a: { x: 20, y: 30, width: 40, height: 20 },
  b: { x: 70, y: 30, width: 40, height: 20 },
  c: { x: 200, y: 100, width: 40, height: 20 },
};
const measured = {
  boxOf: (key: string) => BOXES[key] ?? null,
  shownSize: () => null,
};

const { document } = component(null, "board", {
  root: free([300, 200], "a", "b", "c"),
  a: rect(20, 30),
  b: rect(70, 30),
  c: rect(200, 100),
});
const at = (doc: typeof document, key: string) => {
  const { x, y } = doc.spec.elements[key].props;
  return [x, y];
};
const childrenOf = (doc: typeof document, key = "root") =>
  doc.spec.elements[key].children;
/** 파일로 적었다가 그대로 읽히는 문서인지 */
const readable = (doc: typeof document) =>
  parseDocument("component", serializeDocument(doc)).ok;

describe("맞추기와 옮기기", () => {
  test("하나는 부모에, 여럿은 서로에 맞춘다", () => {
    const { boxOf } = measured;
    const one = alignElements(document, ["a"], { alignment: "right", boxOf });
    const many = alignElements(document, ["a", "c"], {
      alignment: "bottom",
      boxOf,
    });

    expect(at(one, "a")).toEqual([260, 30]);
    expect(at(many, "a")).toEqual([20, 100]);
    expect(at(many, "c")).toEqual([200, 100]);
  });

  test("쌓인 요소는 화살표로 옮기지 않는다", () => {
    const stacked = component(null, "s", {
      root: container("a"),
      a: rect(0, 0),
    }).document;

    expect(at(nudge(document, ["a"], { x: 1, y: -1 }), "a")).toEqual([21, 29]);
    expect(nudge(stacked, ["a"], { x: 1, y: 0 })).toEqual(stacked);
  });

  test("겹치는 차례를 바꾼다", () => {
    const order = (keys: string[], to: Parameters<typeof orderElements>[2]) =>
      childrenOf(orderElements(document, keys, to));

    expect(order(["a"], "front")).toEqual(["b", "c", "a"]);
    expect(order(["c"], "back")).toEqual(["c", "a", "b"]);
    expect(order(["a", "b"], "forward")).toEqual(["c", "a", "b"]);
    expect(order(["a"], "backward")).toEqual(["a", "b", "c"]);
  });
});

describe("묶기와 풀기", () => {
  test("묶으면 자리를 지키고, 풀면 처음으로 돌아간다", () => {
    const grouped = groupElements(document, ["a", "b"], measured);
    if (!grouped) throw new Error("묶지 못했습니다");
    const { key } = grouped;

    expect(childrenOf(grouped.document)).toEqual([key, "c"]);
    expect(at(grouped.document, key)).toEqual([20, 30]);
    expect(at(grouped.document, "a")).toEqual([0, 0]);
    expect(at(grouped.document, "b")).toEqual([50, 0]);
    expect(readable(grouped.document)).toBe(true);

    const inside: Record<string, Box> = {
      [key]: { x: 20, y: 30, width: 90, height: 20 },
      a: { ...BOXES.a, x: 0, y: 0 },
      b: { ...BOXES.b, x: 50, y: 0 },
    };
    const back = ungroupElement(grouped.document, key, {
      ...measured,
      boxOf: (path) => inside[path] ?? null,
    });
    expect(back?.document).toEqual(document);
  });

  test("부모가 다르면 묶지 않는다", () => {
    const nested = component(null, "n", {
      root: free([300, 200], "a", "in"),
      a: rect(20, 30),
      in: free([50, 50], "b"),
      b: rect(0, 0),
    }).document;

    expect(groupElements(nested, ["a", "b"], measured)).toBeNull();
  });

  test("쌓으면 방향과 간격을 놓인 모습에서 고른다", () => {
    const stacked = stackElements(document, ["b", "a"], measured);
    const frame = stacked?.document.spec.elements[stacked.key];

    expect(frame).toMatchObject({
      props: { direction: "horizontal", gap: 10, x: 20, y: 30 },
      children: ["a", "b"],
    });
  });
});

describe("배치 바꾸기", () => {
  test("자유 배치를 쌓으면 둘레가 안쪽 여백이 된다", () => {
    const next = setDirection(document, "root", { measured });

    expect(next.spec.elements.root.props).toMatchObject({
      direction: "horizontal",
      width: { mode: "hug" },
      padding: { top: 30, left: 20, right: 60, bottom: 80 },
    });
    expect(at(next, "a")).toEqual([0, 0]);
  });

  test("쌓은 것을 풀면 그려진 자리에 그대로 있고 '채우기'는 크기로 바뀐다", () => {
    const wide = text("글");
    wide.props.width = { mode: "fill" };
    const stacked = component(null, "s", {
      root: container("a"),
      a: wide,
    }).document;
    const next = setDirection(stacked, "root", { direction: "none", measured });

    expect(at(next, "a")).toEqual([20, 30]);
    expect(next.spec.elements.a.props.width).toEqual({
      mode: "fixed",
      value: 40,
    });
  });
});

describe("복사와 붙이기", () => {
  test("안쪽까지 새 키로 붙이고 원본은 그대로다", () => {
    const source = component(null, "p", {
      root: free([300, 200], "in"),
      in: free([50, 50], "b"),
      b: rect(5, 5),
    }).document;
    const pasted = pasteElements(source, copyElements(source, ["in"]), {
      destination: { parent: "root", index: 1 },
      accepts: () => true,
      shift: 10,
    });
    if (!pasted) throw new Error("붙이지 못했습니다");
    const [copy] = pasted.keys;

    expect(childrenOf(pasted.document)).toEqual(["in", copy]);
    expect(at(pasted.document, copy)).toEqual([10, 10]);
    const [inner] = childrenOf(pasted.document, copy);
    expect(inner).not.toBe("b");
    expect(at(pasted.document, inner)).toEqual([5, 5]);
    expect(readable(pasted.document)).toBe(true);
  });
});

describe("다른 프레임으로 옮기기", () => {
  const nested = component(null, "n", {
    root: free([300, 200], "a", "stack", "c"),
    a: rect(20, 30),
    stack: container("b"),
    b: rect(0, 0),
    c: rect(200, 100),
  }).document;
  const move = (parent: string, index: number) =>
    transferElements(nested, new Map([["a", BOXES.a]]), {
      destination: { parent, index },
      accepts: ({ type }) => type === "Container",
      isFree: (key) => key === "root",
      shownSize: () => null,
    });

  test("쌓는 곳으로 들어가면 자리를 잊고 차례를 갖는다", () => {
    const next = move("stack", 0);

    expect(next && childrenOf(next, "stack")).toEqual(["a", "b"]);
    expect(next && at(next, "a")).toEqual([0, 0]);
  });

  test("자식을 받지 않는 곳에는 넣지 않는다", () => {
    expect(move("c", 0)).toBeNull();
  });
});

describe("그려 넣기", () => {
  test("끌지 않고 누르면 기본 크기, 글자의 높이는 끌어도 내용만큼", () => {
    const frame = drawElement(
      { type: "Container" },
      { at: { x: 3.4, y: 5 }, size: null },
    );
    const label = drawElement(
      { type: "Text" },
      { at: { x: 0, y: 0 }, size: { width: 80, height: 90 } },
    );

    expect(frame.props).toMatchObject({
      x: 3,
      direction: "none",
      width: { mode: "fixed", value: 200 },
    });
    expect(label.props).toMatchObject({
      width: { mode: "fixed", value: 80 },
      height: { mode: "hug" },
    });
  });

  test("요소 하나짜리 컴포넌트는 감싸고 이어서 그린다", () => {
    const single = component(null, "one", { root: text("글") }).document;
    const wrapped = wrapRoot(single, { x: 0, y: 0, width: 30.2, height: 20 });
    const { root } = wrapped.spec;
    const added = insertDrawn(wrapped, rect(5, 5), { parent: root, index: 1 });

    expect(childrenOf(added.document, root)).toEqual(["root", added.key]);
    expect(wrapped.spec.elements[root].props.width).toEqual({
      mode: "fixed",
      value: 31,
    });
    expect(readable(added.document)).toBe(true);
  });
});
