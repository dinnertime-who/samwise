import { expect, test } from "vitest";
import type { Session } from "../../../entities/workspace";
import { checklistShown, ITEMS, newlyDone } from "./items";

function session(...projectIds: (string | null)[]): Session {
  const documents = new Map(
    projectIds.map((projectId, index) => [
      String(index),
      { ref: { kind: "component", projectId, id: String(index) } },
    ]),
  );
  return { documents } as unknown as Session;
}

const state = (done: string[]) => ({
  tour: "done" as const,
  checklist: "open" as const,
  done,
});

test("checks what the saved files show, and keeps it after they are gone", () => {
  const first = newlyDone(ITEMS, [], session("p1"));
  expect(first).toEqual(["component"]);
  expect(newlyDone(ITEMS, first, session())).toEqual([]);
  expect(newlyDone(ITEMS, first, session(null))).toEqual(["share"]);
});

test("shows after the tour until every item is done or it is reopened", () => {
  const all = ITEMS.map((item) => item.id);
  expect(checklistShown(ITEMS, { ...state([]), tour: "new" }, false)).toBe(
    false,
  );
  expect(checklistShown(ITEMS, state(["component"]), false)).toBe(true);
  expect(checklistShown(ITEMS, state(all), false)).toBe(false);
  expect(checklistShown(ITEMS, state(all), true)).toBe(true);
});
