import { expect, test } from "vitest";
import { normalizePagePath } from "./path.ts";

test("URL 경로는 `/`로 시작하고 `?`와 `#` 뒤를 버린다", () => {
  expect(normalizePagePath(" users/:id ")).toBe("/users/:id");
  expect(normalizePagePath("/login?next=%2F#top")).toBe("/login");
  expect(normalizePagePath("")).toBe("/");
});
