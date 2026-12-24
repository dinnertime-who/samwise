import { expect, test } from "vitest";
import { createElement, expandSpec, pageHost } from "../ui-spec/index.ts";
import {
  component,
  container,
  PROJECT,
  page,
  ref,
  workspace,
} from "../ui-spec/test-fixtures.ts";
import { givenName } from "./names.ts";

test("이름을 붙이지 않은 묶음은 컴포넌트 이름으로 부르고, 붙인 이름이 먼저다", () => {
  const card = component(PROJECT, "card", {
    root: container("action"),
    action: createElement("Button"),
  });
  card.document.name = "로그인 카드";
  const home = page("home", {
    root: container("first", "second"),
    first: ref("card"),
    second: ref("card"),
  });
  home.elementNames = { second: "아래 카드" };
  const expansion = expandSpec(
    workspace([card], [home]),
    pageHost(home, PROJECT),
  );

  expect(givenName(expansion, "first")).toBe("로그인 카드");
  expect(givenName(expansion, "second")).toBe("아래 카드");
  // 버튼은 이름 대신 부를 글자가 있고, 페이지의 컨테이너는 컴포넌트가 아니다.
  expect(givenName(expansion, "first/action")).toBeUndefined();
  expect(givenName(expansion, "root")).toBeUndefined();
});
