import { describe, expect, it } from "vitest";
import { findByFirstChar, moveIndex, treeArrow } from "./roving";

describe("moveIndex", () => {
  const at = (from: number) => ({ from, count: 3, axis: "vertical" as const });

  it("끝에서 반대쪽으로 돈다", () => {
    expect(moveIndex("ArrowDown", at(2))).toBe(0);
    expect(moveIndex("ArrowUp", at(0))).toBe(2);
    expect(moveIndex("End", at(0))).toBe(2);
    expect(moveIndex("Home", at(2))).toBe(0);
  });

  it("축이 다른 화살표는 넘겨 둔다", () => {
    expect(moveIndex("ArrowRight", at(0))).toBeNull();
    expect(moveIndex("Home", { from: 0, count: 0, axis: "both" })).toBeNull();
  });
});

describe("findByFirstChar", () => {
  const labels = ["관리자 웹", "고객 웹", "새 프로젝트", "Docs"];

  it("지금 자리 다음부터 돌며 초성이 같은 항목을 찾는다", () => {
    expect(findByFirstChar(labels, 0, "ㄱ")).toBe(1);
    expect(findByFirstChar(labels, 1, "ㄱ")).toBe(0);
    expect(findByFirstChar(labels, 0, "새")).toBe(2);
    expect(findByFirstChar(labels, 0, "d")).toBe(3);
  });

  it("글자 키가 아니거나 맞는 항목이 없으면 null", () => {
    expect(findByFirstChar(labels, 0, "Enter")).toBeNull();
    expect(findByFirstChar(labels, 0, " ")).toBeNull();
    expect(findByFirstChar(labels, 0, "ㅎ")).toBeNull();
  });
});

describe("treeArrow", () => {
  const rows = [
    { id: "card", depth: 0, expanded: true },
    { id: "form", depth: 1, expanded: false },
    { id: "title", depth: 1 },
  ];

  it("왼쪽은 펼친 줄을 접고, 접을 것이 없으면 부모로 간다", () => {
    expect(treeArrow("ArrowLeft", rows, 0)).toEqual({
      type: "toggle",
      id: "card",
    });
    expect(treeArrow("ArrowLeft", rows, 2)).toEqual({
      type: "focus",
      index: 0,
    });
  });

  it("오른쪽은 접힌 줄을 펼치고, 펼친 줄에서는 첫 자식으로 간다", () => {
    expect(treeArrow("ArrowRight", rows, 1)).toEqual({
      type: "toggle",
      id: "form",
    });
    expect(treeArrow("ArrowRight", rows, 0)).toEqual({
      type: "focus",
      index: 1,
    });
    expect(treeArrow("ArrowRight", rows, 2)).toBeNull();
  });
});
