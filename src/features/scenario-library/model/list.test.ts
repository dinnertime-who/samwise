import { expect, test } from "vitest";
import {
  createConnection,
  createPage,
  createScenario,
  createStep,
  type ProjectContents,
} from "../../../shared/ui-spec";
import { arrangeScenarios, pageOrder } from "./list.ts";

const login = createPage({ name: "로그인" });
const home = createPage({ name: "대시보드" });

function scenario(name: string, pageIds: string[]) {
  const steps = pageIds.map((pageId) => createStep(pageId));
  const connections = steps
    .slice(1)
    .map((step, index) => createConnection(steps[index]?.id ?? "", step.id));
  return {
    ...createScenario({ name }),
    startStepId: steps[0]?.id ?? null,
    steps,
    connections,
  };
}

test("시작 페이지별로 묶고, 시작이 없는 것은 끝에 둔다", () => {
  const project: ProjectContents = {
    id: "p",
    pages: [login, home],
    roles: [],
    scenarios: [
      scenario("빈 것", []),
      scenario("둘러보기", [home.id]),
      scenario("로그인", [login.id, home.id, login.id]),
    ],
  };
  const groups = arrangeScenarios(project, "");
  expect(groups.map((group) => group.title)).toEqual([
    "대시보드에서 시작",
    "로그인에서 시작",
    "시작 페이지 없음",
  ]);
  expect(groups[1]?.items[0]?.summary).toBe("권한 없음, 페이지 2개");
});

test("다시 지나는 페이지에는 처음 순서를 붙인다", () => {
  const order = pageOrder(scenario("왕복", [login.id, home.id, login.id]));
  expect([...order]).toEqual([
    [login.id, 1],
    [home.id, 2],
  ]);
});
