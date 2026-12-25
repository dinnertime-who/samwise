import { expect, test } from "vitest";
import { kebabName, searchIcons } from "./icon-library.ts";
import { arrowOf, canvasShortcutOf, shortcutOf } from "./shortcuts.ts";

const press = (code: string, ...held: string[]) => ({
  code,
  metaKey: held.includes("⌘"),
  ctrlKey: false,
  altKey: held.includes("⌥"),
  shiftKey: held.includes("⇧"),
});

test("키의 자리와 함께 누른 키로 일을 고른다", () => {
  expect(shortcutOf(press("KeyG", "⌘"))).toBe("group");
  expect(shortcutOf(press("KeyG", "⌘", "⇧"))).toBe("ungroup");
  expect(shortcutOf(press("KeyG"))).toBeNull();
  expect(canvasShortcutOf(press("KeyR"))).toBe("rectangle");
  expect(canvasShortcutOf(press("KeyR", "⌘"))).toBeNull();
});

test("화살표는 1, ⇧와 함께는 10이다", () => {
  expect(arrowOf(press("ArrowUp"))).toMatchObject({ axis: "y", distance: 1 });
  expect(arrowOf(press("ArrowLeft", "⇧"))).toMatchObject({ distance: 10 });
  expect(arrowOf(press("ArrowLeft", "⌥"))).toBeNull();
});

test("아이콘은 lucide의 이름으로 찾고, 말로 시작하는 것이 먼저다", () => {
  const icons = ["ArrowUpRight", "CircleArrowUp", "Heading1"].map((name) => ({
    name: kebabName(name),
    nodes: [],
  }));

  expect(icons.map(({ name }) => name)).toEqual([
    "arrow-up-right",
    "circle-arrow-up",
    "heading-1",
  ]);
  expect(searchIcons(icons, "arrow up").map(({ name }) => name)).toEqual([
    "arrow-up-right",
    "circle-arrow-up",
  ]);
});
