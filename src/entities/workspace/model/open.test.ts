import { beforeEach, expect, test, vi } from "vitest";
import * as api from "../../../shared/api/index.ts";
import {
  leaveToStart,
  openLastWorkspace,
  openWorkspaceAt,
  watchOpenRequests,
} from "./open.ts";
import { openedNow, workspaceStore } from "./store.ts";

vi.mock("../../../shared/api/index.ts", async (original) => ({
  ...(await original<typeof api>()),
  loadAppState: vi.fn(async () => ({
    recentWorkspaces: [],
    lastWorkspacePath: "/work/last",
  })),
  onOpenRequested: vi.fn(async () => () => {}),
  openWorkspace: vi.fn(),
  takeOpenRequest: vi.fn(async () => null),
}));

beforeEach(() => {
  vi.mocked(api.openWorkspace).mockReset();
  vi.mocked(api.openWorkspace).mockImplementation(async (path) => ({
    path,
    name: "회사",
  }));
  workspaceStore.setState({
    view: { phase: "start" },
    switchFailure: null,
    alert: null,
  });
});

/** 앱이 켜져 있는 동안 파일을 두 번 누른다. */
async function doubleClick(path: string): Promise<void> {
  vi.mocked(api.takeOpenRequest).mockResolvedValueOnce(path);
  watchOpenRequests();
  await vi.mocked(api.onOpenRequested).mock.lastCall?.[0]();
}

test("파일을 두 번 눌러 켜면 마지막에 연 것 대신 그 워크스페이스를 연다", async () => {
  vi.mocked(api.takeOpenRequest).mockResolvedValueOnce("/work/clicked");
  await openLastWorkspace();
  expect(openedNow()?.path).toBe("/work/clicked");
  expect(api.openWorkspace).toHaveBeenCalledTimes(1);
});

test("켜져 있을 때 두 번 누르면 바꿔 열고, 이미 연 것이면 그대로 둔다", async () => {
  await openWorkspaceAt("/work/last");
  await doubleClick("/work/clicked");
  expect(openedNow()?.path).toBe("/work/clicked");
  await doubleClick("/work/clicked");
  expect(api.openWorkspace).toHaveBeenCalledTimes(2);
});

test("다른 것을 열지 못하면 열어 둔 것을 그대로 두고 이유를 담는다", async () => {
  await openWorkspaceAt("/work/last");
  const error = { code: "notWorkspace", message: "워크스페이스가 아닙니다" };
  vi.mocked(api.openWorkspace).mockRejectedValueOnce(error);
  await openWorkspaceAt("/work/other");
  expect(openedNow()?.path).toBe("/work/last");
  expect(workspaceStore.getState().switchFailure).toEqual({
    path: "/work/other",
    error,
  });
});

test("첫 화면에서 열지 못하면 첫 화면에 이유를 담는다", async () => {
  const error = { code: "folderMissing", message: "폴더를 찾지 못했습니다" };
  vi.mocked(api.openWorkspace).mockRejectedValueOnce(error);
  await openWorkspaceAt("/work/gone");
  expect(workspaceStore.getState().view).toEqual({
    phase: "start",
    error: { path: "/work/gone", error },
  });
});

test("첫 화면으로 돌아간다", async () => {
  await openWorkspaceAt("/work/last");
  await leaveToStart();
  expect(workspaceStore.getState().view).toEqual({ phase: "start" });
});
