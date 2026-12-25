import { describe, expect, test } from "vitest";
import { parseDocument, serializeDocument, toIconNodes } from "./index.ts";
import { component, container, ref, text } from "./test-fixtures.ts";

const { document } = component(null, "card", {
  root: container("title", "go"),
  title: text("제목"),
  go: ref("button"),
});

const PLACEMENT = [
  "x",
  "y",
  "absolute",
  "rotation",
  "opacity",
  "clip",
  "height",
];

/** 자리가 없던 버전 1의 파일로 되돌린다. */
function asVersion1(): string {
  const raw = JSON.parse(serializeDocument(document));
  raw.formatVersion = 1;
  for (const element of Object.values<{
    type: string;
    props: Record<string, unknown>;
  }>(raw.spec.elements)) {
    for (const name of PLACEMENT) {
      if (name === "height" && element.type !== "Component") continue;
      delete element.props[name];
    }
  }
  return JSON.stringify(raw);
}

describe("버전 1 파일", () => {
  test("모습이 같은 자리 값을 채워 읽는다", () => {
    expect(parseDocument("component", asVersion1())).toEqual({
      ok: true,
      document,
    });
  });
});

describe("아이콘 조각", () => {
  test("그리는 속성만 남긴다", () => {
    expect(
      toIconNodes([["circle", { cx: 12, cy: 12, r: 10, key: "k" }]]),
    ).toEqual([["circle", { cx: "12", cy: "12", r: "10" }]]);
  });

  test("모르는 태그와 주소가 든 값은 받지 않는다", () => {
    expect(toIconNodes([["script", {}]])).toBeNull();
    expect(
      toIconNodes([["path", { d: "M0 0", fill: "url(https://a.b)" }]]),
    ).toBeNull();
  });
});
