import { expect, test } from "vitest";
import {
  createPage,
  createScenario,
  createStep,
  pageViewports,
} from "./index.ts";

test("페이지를 지나는 시나리오의 화면 크기를 쓰고, 없으면 1440×900이다", () => {
  const page = createPage({ name: "로그인" });
  const scenario = (name: string, width: number) => {
    const document = createScenario({ name, viewport: { width, height: 800 } });
    document.steps.push(createStep(page.id));
    return document;
  };
  const scenarios = [
    scenario("다", 390),
    scenario("가", 1280),
    scenario("나", 390),
    createScenario({ name: "지나지 않음", viewport: { width: 1, height: 1 } }),
  ];

  expect(pageViewports({ scenarios }, page.id)).toEqual([
    { width: 1280, height: 800 },
    { width: 390, height: 800 },
  ]);
  expect(pageViewports({ scenarios: [] }, page.id)).toEqual([
    { width: 1440, height: 900 },
  ]);
});
