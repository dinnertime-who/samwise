import { describe, expect, it } from "vitest";
import type {
  ActionFailure,
  DesignElement,
  PageResult,
  RunResult,
  ScreenResult,
} from "../../../shared/inspection";
import { follow } from "./frame.ts";
import { graphLayout, NODE } from "./graph-layout.ts";
import { progressNodes } from "./progress.ts";
import { notFoundText } from "./reasons.ts";
import { screenDifferences } from "./screen.ts";
import { initialSelection } from "./selection.ts";
import { valueLines } from "./values.ts";
import {
  failedInto,
  failureAt,
  failurePages,
  graphNodes,
  verdictSummary,
} from "./verdict.ts";

const button = (path: string, name?: string): DesignElement => ({
  path,
  ...(name && { name }),
  type: "Button",
  text: "로그인",
  mark: null,
  children: [],
});

const screen = (over: Partial<ScreenResult>): ScreenResult => ({
  elements: [button("card", "로그인 카드"), button("card/ok"), button("link")],
  failures: [],
  unchecked: [],
  design: { image: null, values: {} },
  actual: { image: null, values: {} },
  ...over,
});

const moved = (path: string) =>
  ({
    kind: "valueMismatch",
    path,
    property: "y",
    design: 10,
    actual: 14,
  }) as const;

describe("요소별로 묶기", () => {
  it("위치만 다른 요소는 따로 접고 다른 요소의 수에는 센다", () => {
    const found = screenDifferences(
      screen({
        failures: [
          moved("link"),
          moved("card/ok"),
          {
            kind: "valueMismatch",
            path: "card/ok",
            property: "height",
            design: 44,
            actual: 40,
          },
        ],
      }),
    );
    expect(found.different.map((item) => item.name)).toEqual([
      ["로그인 카드", "로그인"],
    ]);
    expect(found.different[0]?.rows.map((row) => row.label)).toEqual([
      "세로 위치",
      "높이",
    ]);
    expect(found.positionOnly.map((item) => item.path)).toEqual(["link"]);
    expect(found.count).toBe(2);
  });

  it("같은 실제 요소를 가리키는 요소는 위치만 달라도 접지 않는다", () => {
    const found = screenDifferences(
      screen({
        failures: [
          moved("link"),
          { kind: "sameElement", paths: ["link", "card/ok"] },
        ],
      }),
    );
    expect(found.positionOnly).toEqual([]);
    expect(found.shared).toHaveLength(1);
    expect(found.count).toBe(2);
  });
});

describe("값의 글", () => {
  const side = { width: 1, color: { r: 212, g: 212, b: 216, a: 1 } };

  it("투명도가 있는 색과 비밀번호 입력창의 글자", () => {
    const color = { r: 37, g: 99, b: 235, a: 0.5 };
    expect(valueLines("background", color)[0]?.text).toBe("#2563EB 50%");
    expect(valueLines("content", null)).toEqual([{ text: "입력됨" }]);
  });

  it("네 변과 네 모서리는 같을 때만 하나로 적는다", () => {
    const all = { top: side, right: side, bottom: side, left: side };
    expect(valueLines("borders", all).map((line) => line.text)).toEqual([
      "1px #D4D4D8",
    ]);
    expect(valueLines("borders", { ...all, left: null })).toHaveLength(4);
    const round = [6, 6] as [number, number];
    const corners = {
      topLeft: round,
      topRight: round,
      bottomRight: round,
      bottomLeft: round,
    };
    expect(valueLines("radius", corners)).toEqual([{ text: "6px" }]);
    expect(valueLines("radius", { ...corners, topLeft: [6, 4] })).toHaveLength(
      4,
    );
  });
});

it("같은 글자의 버튼이 여럿이면 개수를 적는다", () => {
  const text = notFoundText(button("ok"), { reason: "multiple", count: 3 });
  expect(text).toBe("같은 글자의 버튼이 3개입니다.");
});

const page = (stepId: string, over: Partial<PageResult>): PageResult => ({
  stepId,
  pageId: stepId,
  pageName: stepId,
  verdict: "unknown",
  expectations: [],
  screen: null,
  ...over,
});

const failure = (over: Partial<ActionFailure>): ActionFailure => ({
  login: false,
  at: { type: "connection", connectionId: "c", fromStepId: "a", toStepId: "b" },
  reason: { kind: "pathNotReached" },
  actions: [],
  expectations: [],
  url: "",
  screenshot: null,
  ...over,
});

const run = (over: Partial<RunResult>): RunResult => ({
  formatVersion: 1,
  outcome: "finished",
  startedAt: 0,
  finishedAt: 0,
  url: "",
  accountName: null,
  specHash: "",
  viewport: { width: 800, height: 600 },
  deviceScaleFactor: 2,
  verdict: "failed",
  uncheckedCount: 0,
  failure: null,
  pages: [page("a", { verdict: "passed" }), page("b", {})],
  ...over,
});

describe("동작 실패", () => {
  it("연결선의 실패는 도착하려던 단계에서 보여준다", () => {
    const result = run({ failure: failure({}) });
    expect(failedInto(result)).toBe("b");
    expect(initialSelection(result).stepId).toBe("b");
    expect(failureAt(result, "a")).toBeNull();
    expect(failureAt(result, "b")).not.toBeNull();
    expect(graphNodes(result).map((node) => node.note)).toEqual([
      "통과",
      "확인 못 함",
    ]);
  });

  it("로그인 준비의 실패는 어느 단계에서나 보여준다", () => {
    const result = run({
      failure: failure({ login: true }),
      pages: [page("a", {}), page("b", {})],
    });
    expect(failedInto(result)).toBeNull();
    expect(failureAt(result, "a")).not.toBeNull();
    expect(failureAt(result, "b")).not.toBeNull();
  });

  it("로그인 준비의 단계 id가 겹쳐도 이 결과의 페이지로 보지 않는다", () => {
    const login = failure({ login: true });
    expect(failurePages(run({ failure: login }), login)).toEqual({});
  });
});

it("길이가 다른 창을 함께 굴려도 긴 쪽이 튀지 않는다", () => {
  // 짧은 쪽이 500에서 끝에 걸린 뒤 10만큼 되돌리면 긴 쪽도 10만큼만 간다.
  expect(follow(1000, -10, 490)).toBe(990);
  // 걸리지 않으면 옮긴 만큼 그대로다.
  expect(follow(30, 40, 70)).toBe(70);
  // 이미 끝에 걸린 쪽은 반대로 가지 않는다.
  expect(follow(500, -500, 500)).toBe(500);
});

describe("그래프의 세로 자리", () => {
  const height = 180;
  const tops = (positions: Record<string, number>) =>
    graphLayout(["a", "b", "c"], positions, height).nodes.map((node) => node.y);

  it("넓게 놓인 시나리오는 높이 안으로 줄이고 순서를 지킨다", () => {
    const [a = 0, b = 0, c = 0] = tops({ a: 500, b: 0, c: 1000 });
    expect(b).toBeLessThan(a);
    expect(a).toBeLessThan(c);
    expect(b).toBeGreaterThan(0);
    expect(c + NODE.height).toBeLessThan(height);
  });

  it("지워진 단계와 한 줄로 놓인 단계는 가운데에 둔다", () => {
    const middle = (height - NODE.height) / 2;
    expect(tops({ a: 40, b: 40 })).toEqual([middle, middle, middle]);
  });
});

describe("판정 옆의 까닭", () => {
  it("동작 실패는 도착할 페이지와 이유를, 아니면 다른 요소의 수를 적는다", () => {
    const stopped = run({
      failure: failure({ reason: { kind: "pathNotReached" } }),
      pages: [page("a", {}), page("b", {})],
    });
    expect(verdictSummary(stopped).note).toBe("b: 주소에 도착하지 못함");
    const differ = run({
      failure: null,
      pages: [page("a", { screen: screen({ failures: [moved("link")] }) })],
    });
    expect(verdictSummary(differ).note).toBe("요소 1개가 다름");
  });
});

describe("진행 그래프", () => {
  const steps = ["s1", "s2", "s3"].map((stepId) => ({
    stepId,
    pageId: stepId,
    pageName: stepId,
    path: "/",
    expectations: [],
    actions: [],
  }));
  const settling = {
    stepId: "s2",
    login: false,
    phase: "settling",
    since: 1000,
  } as const;

  it("지난 단계는 판정하지 않고, 지금 단계에 초를 적는다", () => {
    expect(progressNodes(steps, settling, 7400)).toMatchObject([
      { state: "done", note: "지남" },
      { state: "running", note: "글꼴과 이미지 기다리는 중 6초" },
      { state: "waiting", note: "남음" },
    ]);
  });

  it("로그인 준비의 단계는 id가 같아도 이 시나리오의 단계가 아니다", () => {
    const login = { ...settling, login: true };
    const states = progressNodes(steps, login, 7400).map((node) => node.state);
    expect(states).toEqual(["waiting", "waiting", "waiting"]);
  });
});
