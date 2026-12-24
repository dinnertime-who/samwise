import { expect, test } from "vitest";
import { actionSummary } from "./summary.ts";

const nameOf = (path: string | null) => path ?? "대상 없음";

test("연결선에는 행동이 하나면 그것을, 여럿이면 수를, 덜 채웠으면 '행동 필요'를 적는다", () => {
  const click = { type: "click" as const, target: "메뉴" };
  expect(actionSummary([click], nameOf)).toBe("메뉴 누름");
  expect(actionSummary([click, click], nameOf)).toBe("행동 2개");
  expect(actionSummary([], nameOf)).toBe("행동 필요");
  expect(
    actionSummary([click, { type: "fill", target: "칸", value: null }], nameOf),
  ).toBe("행동 필요");
});
