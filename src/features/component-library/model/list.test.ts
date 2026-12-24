import { describe, expect, test } from "vitest";
import { freeName } from "../../../shared/lib/names.ts";
import { arrange, type ListItem } from "./list.ts";

function item(
  name: string,
  extra: Partial<Omit<ListItem, "name">> = {},
): ListItem {
  return {
    key: name,
    name,
    owner: null,
    category: "",
    icon: "button",
    modifiedAt: 0,
    ref: { kind: "component", projectId: null, id: "a" },
    ...extra,
  };
}

const items = [
  item("사용자 행", { category: "사용자", owner: "p", modifiedAt: 3 }),
  item("이름 없는 것", { modifiedAt: 1 }),
  item("삭제 버튼", { category: "버튼", owner: "p", modifiedAt: 2 }),
  item("로그인 카드", { category: "로그인" }),
  item("제목 글자", { category: "글자" }),
  item("x.json", { ref: null, blocked: "JSON이 깨졌습니다" }),
];

const titles = (listed: ReturnType<typeof arrange>) =>
  listed.groups.map((group) => group.title);
const names = (listed: ReturnType<typeof arrange>) =>
  listed.groups.flatMap((group) => group.items.map((one) => one.name));

describe("컴포넌트 목록", () => {
  test("분류순은 기본 분류가 먼저이고 분류가 빈 것은 '분류 없음'으로 끝에 온다", () => {
    const listed = arrange(items, {
      scope: "all",
      sort: "category",
      query: "",
    });

    expect(titles(listed)).toEqual([
      "글자",
      "버튼",
      "로그인",
      "사용자",
      "분류 없음",
    ]);
    expect(listed.blocked.map((one) => one.name)).toEqual(["x.json"]);
  });

  test("최근 수정순은 분류 제목 없이 한 줄이고, 소속과 검색어로 거른다", () => {
    const listed = arrange(items, {
      scope: "project",
      sort: "modified",
      query: "",
    });

    expect(titles(listed)).toEqual([undefined]);
    expect(names(listed)).toEqual(["사용자 행", "삭제 버튼"]);
    expect(listed.blocked).toEqual([]);
    expect(
      names(arrange(items, { scope: "all", sort: "name", query: " 버튼 " })),
    ).toEqual(["삭제 버튼"]);
  });

  test("새 이름은 쓰지 않는 가장 작은 번호를 붙인다", () => {
    expect(freeName("새 버튼", [])).toBe("새 버튼");
    expect(freeName("새 버튼", ["새 버튼", "새 버튼 3"])).toBe("새 버튼 2");
  });
});
