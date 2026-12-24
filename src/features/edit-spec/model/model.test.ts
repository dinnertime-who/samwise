import { describe, expect, test } from "vitest";
import {
  componentHost,
  expandSpec,
  pageHost,
  serializeDocument,
} from "../../../shared/ui-spec/index.ts";
import {
  component,
  container,
  PROJECT,
  page,
  ref,
  text,
  workspace,
} from "../../../shared/ui-spec/test-fixtures.ts";
import { dropAt, zoneAt } from "./drop.ts";
import { measureLines } from "./measure.ts";
import {
  acceptsChildren,
  addElement,
  canAdd,
  deleteElement,
  moveByKey,
  setOverride,
} from "./operations.ts";
import {
  clickPath,
  enteredPaths,
  enterPath,
  parentPath,
  targetAt,
  visibleChildren,
} from "./target.ts";
import type { SpecContext } from "./types.ts";
import { fromColorValue, parsePadding, toColorValue } from "./values.ts";

// 페이지 > [제목, 카드 자리(card > [행(row) > [글자(label)], 버튼 자리(button)]), 상자 자리(frame > [넣은 글자])]
const button = component(null, "button", { root: text("버튼") });
const row = component(null, "row", {
  root: container("label"),
  label: text("라벨"),
});
const card = component(null, "card", {
  root: container("line", "go"),
  line: ref("row"),
  go: ref("button"),
});
const frame = component(null, "frame", { root: container() });
const home = page("home", {
  root: container("title", "c", "f"),
  title: text("제목"),
  c: ref("card"),
  f: ref("frame", "inserted"),
  inserted: text("넣은 글자"),
});

function contextOf(document = home): SpecContext & { document: typeof home } {
  const library = workspace([button, row, card, frame], [document]);
  const host = pageHost(document, PROJECT);
  return { document, host, library, expansion: expandSpec(library, host) };
}

const context = contextOf();
const { expansion } = context;

describe("선택, 들어가기, 한 단계 위", () => {
  test("묶음 안쪽을 누르면 묶음 전체, 들어갈 때마다 한 겹", () => {
    expect(clickPath(expansion, null, "c/line/label")).toBe("c");
    expect(enterPath(expansion, "c", "c/line/label")).toBe("c/line");
    expect(enterPath(expansion, "c/line", "c/line/label")).toBe(
      "c/line/label",
    );
    expect(enterPath(expansion, "c/line/label", "c/line/label")).toBeNull();
  });

  test("들어가 있으면 같은 묶음의 다른 요소를 바로 누른다", () => {
    expect(clickPath(expansion, "c/line", "c/go")).toBe("c/go");
    expect(clickPath(expansion, "c/line", "c/line/label")).toBe("c/line");
    expect(clickPath(expansion, "c/go", "title")).toBe("title");
  });

  test("Enter로 들어가면 첫 안쪽 요소다. 요소 하나짜리에는 들어갈 곳이 없다", () => {
    expect(enterPath(expansion, "c")).toBe("c/line");
    expect(enterPath(expansion, "c/go")).toBeNull();
    expect(enterPath(expansion, "title")).toBeNull();
  });

  test("놓은 컴포넌트에 넣은 자식은 문서의 요소라 바로 고른다", () => {
    expect(clickPath(expansion, null, "inserted")).toBe("inserted");
    expect(targetAt(context, "inserted")).toMatchObject({ type: "own" });
    expect(parentPath(expansion, "inserted")).toBe("f");
  });

  test("부모는 경로의 글자가 아니라 컨테이너를 따른다", () => {
    expect(parentPath(expansion, "c/line/label")).toBe("c/line");
    expect(parentPath(expansion, "c/go")).toBe("c");
    expect(parentPath(expansion, "c")).toBe("root");
    expect(parentPath(expansion, "root")).toBeNull();
  });

  test("묶음의 안쪽은 들어갔을 때만 목록에 나온다", () => {
    const shown = (selected: string | null, path: string) =>
      visibleChildren(expansion, enteredPaths(expansion, selected), path);
    expect(shown(null, "c")).toEqual([]);
    expect(shown("c", "c")).toEqual([]);
    expect(shown("c/go", "c")).toEqual(["c/line", "c/go"]);
    expect(shown("c/go", "c/line")).toEqual([]);
    expect(shown(null, "f")).toEqual(["inserted"]);
  });
});

describe("선택한 것의 종류", () => {
  test("놓은 자리와 안쪽 요소", () => {
    expect(targetAt(context, "c")).toMatchObject({
      type: "placement",
      key: "c",
      single: false,
    });
    expect(targetAt(context, "c/go")).toMatchObject({
      type: "inner",
      key: "c",
      relative: "go",
      component: { document: { id: "button" } },
    });
    expect(targetAt(context, "gone")).toBeNull();
  });
});

describe("문서 바꾸기", () => {
  const children = (document: typeof home, key: string) =>
    document.spec.elements[key]?.children;

  test("컨테이너를 선택하면 그 안 끝에, 아니면 바로 뒤에 더한다", () => {
    const inside = addElement(context, "f", { type: "Text" });
    expect(children(inside?.document as typeof home, "f")).toEqual([
      "inserted",
      inside?.select,
    ]);
    const after = addElement(context, "title", { type: "Button" });
    expect(children(after?.document as typeof home, "root")).toEqual([
      "title",
      after?.select,
      "c",
      "f",
    ]);
    // 안쪽 요소를 선택했으면 놓은 자리 뒤다.
    const outside = addElement(context, "c/go", { type: "Text" });
    expect(children(outside?.document as typeof home, "root")).toEqual([
      "title",
      "c",
      outside?.select,
      "f",
    ]);
  });

  test("맨 바깥이 자식을 받지 않는 컴포넌트에는 더할 수 없다", () => {
    const library = workspace([button]);
    const host = componentHost(button);
    expect(
      canAdd({
        document: button.document,
        host,
        library,
        expansion: expandSpec(library, host),
      }),
    ).toBe(false);
    expect(canAdd(context)).toBe(true);
  });

  test("지운 뒤에는 다음 형제, 앞 형제, 부모 순으로 선택한다", () => {
    expect(deleteElement(home, "c")?.select).toBe("f");
    expect(deleteElement(home, "f")?.select).toBe("c");
    expect(deleteElement(home, "inserted")?.select).toBe("f");
    expect(deleteElement(home, "root")).toBeNull();
  });

  test("바로 앞이 자식을 받는 놓은 컴포넌트면 그 안으로 옮긴다", () => {
    const swapped = moveByKey(context, "title", "down");
    const moved = contextOf(swapped?.document);
    expect(moveByKey(moved, "title", "in")).toBeNull(); // 앞은 카드(묶음)
    const last = moveByKey(context, "c", "down");
    const next = contextOf(last?.document);
    const into = moveByKey(next, "c", "in");
    expect(children(into?.document as typeof home, "f")).toEqual([
      "inserted",
      "c",
    ]);
  });

  test("안쪽에서 바꾼 값은 맨 바깥 자리에 적고, 되돌리면 흔적이 없다", () => {
    const changed = setOverride(home, {
      key: "c",
      relative: "go",
      field: "text",
      value: "로그인",
    });
    expect(changed.spec.elements.c?.props).toMatchObject({
      overrides: { go: { text: "로그인" } },
    });
    const back = setOverride(changed, {
      key: "c",
      relative: "go",
      field: "text",
      value: undefined,
    });
    expect(serializeDocument(back)).toBe(serializeDocument(home));
  });
});

describe("끌어 놓을 자리", () => {
  const accepts = acceptsChildren(context);
  const drop = (moving: string, over: string, zone: "before" | "after") =>
    dropAt(home.spec, accepts, { moving, over, zone });

  test("같은 부모에서 뒤로 옮기면 자신을 뺀 자리를 센다", () => {
    expect(drop("title", "c", "after")).toEqual({ parent: "root", index: 1 });
    expect(drop("title", "f", "after")).toEqual({ parent: "root", index: 2 });
  });

  test("지금 자리, 자기 안, 맨 바깥의 앞뒤에는 놓지 않는다", () => {
    expect(drop("title", "c", "before")).toBeNull();
    expect(drop("title", "root", "before")).toBeNull();
    expect(
      dropAt(home.spec, accepts, {
        moving: "f",
        over: "inserted",
        zone: "after",
      }),
    ).toBeNull();
  });

  test("자식을 받는 요소는 가운데가 안쪽이다", () => {
    expect(zoneAt(0.5, { inside: true, edgeOnly: false })).toBe("inside");
    expect(zoneAt(0.1, { inside: true, edgeOnly: false })).toBe("before");
    expect(zoneAt(0.6, { inside: false, edgeOnly: false })).toBe("after");
  });
});

describe("간격", () => {
  const parent = { left: 0, top: 0, width: 360, height: 200 };
  const rect = { left: 24, top: 100, width: 312, height: 44 };

  test("쌓는 방향은 형제까지, 나머지는 부모까지 재고 0은 뺀다", () => {
    const lines = measureLines(rect, {
      parent,
      previous: { left: 24, top: 40, width: 312, height: 40 },
      direction: "vertical",
    });
    expect(lines.map((line) => line.length)).toEqual([20, 56, 24, 24]);
    const flush = measureLines(parent, { parent, direction: "vertical" });
    expect(flush).toEqual([]);
  });
});

describe("패널에 적는 값", () => {
  test("안쪽 여백은 한 칸에 1~4개", () => {
    expect(parsePadding("12")).toEqual({
      top: 12,
      right: 12,
      bottom: 12,
      left: 12,
    });
    expect(parsePadding("12, 24")).toEqual({
      top: 12,
      right: 24,
      bottom: 12,
      left: 24,
    });
    expect(parsePadding("1,2,3,4")).toEqual({
      top: 1,
      right: 2,
      bottom: 3,
      left: 4,
    });
    expect(parsePadding("-1")).toBeUndefined();
    expect(parsePadding("1,2,3,4,5")).toBeUndefined();
  });

  test("불투명도는 색의 뒤 두 자리다", () => {
    expect(toColorValue("#00000080")).toEqual({ hex: "#000000", opacity: 50 });
    expect(fromColorValue({ hex: "#000000", opacity: 50 })).toBe("#00000080");
    expect(fromColorValue({ hex: "#000000", opacity: 100 })).toBe("#000000");
  });
});
