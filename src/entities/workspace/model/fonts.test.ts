import { beforeEach, describe, expect, test, vi } from "vitest";
import type { FontFile, FontList } from "../../../shared/api/index.ts";
import { nextEpoch } from "./epoch.ts";
import { loadFonts } from "./fonts.ts";
import { NO_FONTS, workspaceStore } from "./store.ts";

const listFonts = vi.hoisted(() => vi.fn<() => Promise<FontList>>());
vi.mock("../../../shared/api/index.ts", () => ({ listFonts }));
vi.mock("../../../shared/ui-spec/render/fonts.ts", () => ({
  registerFonts: () => Promise.resolve({ failed: [] }),
}));

const list = (family: string): FontList => ({
  fonts: [{ family } as FontFile],
  problems: [],
});

/** 부른 순서와 다르게 끝낼 수 있는 읽기 */
function held(): (value: FontList) => void {
  let release: (value: FontList) => void = () => {};
  listFonts.mockReturnValueOnce(
    new Promise((resolve) => {
      release = resolve;
    }),
  );
  return (value) => release(value);
}

const families = () => workspaceStore.getState().fonts.families;

describe("글꼴 읽기", () => {
  beforeEach(() => workspaceStore.setState({ fonts: NO_FONTS }));

  test("늦게 끝난 앞의 읽기는 버린다", async () => {
    const first = held();
    const second = held();
    const calls = [loadFonts(), loadFonts()];
    second(list("새 글꼴"));
    first(list("옛 글꼴"));
    await Promise.all(calls);
    expect(families()).toEqual(["새 글꼴"]);
  });

  test("읽는 동안 워크스페이스가 바뀌면 버린다", async () => {
    const release = held();
    const call = loadFonts();
    nextEpoch();
    release(list("앞 워크스페이스"));
    await call;
    expect(families()).toEqual([]);
  });
});
