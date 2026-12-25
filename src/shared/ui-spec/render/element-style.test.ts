import { describe, expect, test } from "vitest";
import { createElement, type Size } from "../index.ts";
import { elementStyle } from "./element-style.ts";

function box(width: Size, height: Size) {
  const element = createElement("Container");
  Object.assign(element.props, { width, height });
  return element;
}

const fill: Size = { mode: "fill" };
const hug: Size = { mode: "hug" };
const fixed: Size = { mode: "fixed", value: 120 };

describe("채우기는 부모가 쌓는 방향을 따른다", () => {
  test("가로 부모에서 너비는 남는 자리를 나누고 높이는 늘어난다", () => {
    const style = elementStyle(box(fill, fill), "horizontal");

    expect(style).toMatchObject({
      flex: "1 1 0",
      minWidth: 0,
      alignSelf: "stretch",
    });
    expect(style).not.toHaveProperty("width");
    expect(style).not.toHaveProperty("height");
  });

  test("세로 부모에서 높이는 남는 자리를 나누되 내용보다 작아지지 않는다", () => {
    const style = elementStyle(box(fill, fill), "vertical");

    expect(style).toMatchObject({
      flex: "1 1 0",
      alignSelf: "stretch",
    });
    expect(style).not.toHaveProperty("minHeight");
    expect(style).not.toHaveProperty("width");
    expect(style).not.toHaveProperty("height");
  });
});

describe("고정 크기는 줄어들지 않는다", () => {
  test("주축에서는 flex-shrink가 0이다", () => {
    expect(elementStyle(box(fixed, hug), "horizontal")).toMatchObject({
      width: "120px",
      flex: "0 0 auto",
    });
  });

  test("교차축에서는 크기만 적고 부모 너비로 줄이지 않는다", () => {
    const style = elementStyle(box(fixed, fixed), "vertical");

    expect(style).toMatchObject({ width: "120px", height: "120px" });
    expect(style).not.toHaveProperty("maxWidth");
  });
});

test("내용만큼의 높이는 줄어들지 않는다", () => {
  expect(elementStyle(box(hug, hug), "vertical")).toMatchObject({
    height: "fit-content",
    flex: "0 0 auto",
  });
});

test("입력창의 내용만큼 크기는 줄 높이, 여백, 테두리로 정한다", () => {
  const input = createElement("Input");
  input.props.width = hug;

  expect(elementStyle(input, "vertical")).toMatchObject({
    width: "calc(20ch + 26px)",
    height: "39px",
    maxWidth: "100%",
  });
});

describe("맨 바깥 요소", () => {
  test("높이가 고정이 아니면 틀의 최소 높이를 채우고 늘어난다", () => {
    for (const height of [hug, fill]) {
      expect(elementStyle(box(fill, height), null)).toMatchObject({
        flex: "1 0 auto",
        alignSelf: "stretch",
      });
    }
  });

  test("높이가 고정이면 늘어나지 않는다", () => {
    expect(elementStyle(box(fill, fixed), null)).toMatchObject({
      height: "120px",
      flex: "0 0 auto",
    });
  });
});

test("글꼴 이름은 따옴표로 감싸고 일반 글꼴 이름은 그대로 둔다", () => {
  const text = createElement("Text");

  expect(elementStyle(text, "vertical").fontFamily).toBe("sans-serif");
  text.props.fontFamily = "Noto Sans KR";
  expect(elementStyle(text, "vertical").fontFamily).toBe(
    '"Noto Sans KR", sans-serif',
  );
});

describe("놓인 자리", () => {
  test("자유 배치 부모에서는 x, y에 그린다", () => {
    const element = box(fixed, fixed);
    Object.assign(element.props, { x: 12, y: 34, rotation: 30, opacity: 0.5 });

    expect(elementStyle(element, "none")).toMatchObject({
      position: "absolute",
      left: "12px",
      top: "34px",
      rotate: "30deg",
      opacity: 0.5,
    });
  });

  test("쌓는 부모에서는 차례에서 뺀 요소만 x, y를 쓴다", () => {
    const element = box(fixed, fixed);
    Object.assign(element.props, { x: 12, y: 34 });
    expect(elementStyle(element, "vertical")).not.toHaveProperty("left");

    element.props.absolute = true;
    expect(elementStyle(element, "vertical")).toMatchObject({ left: "12px" });
  });
});
