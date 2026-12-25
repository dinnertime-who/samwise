import { beforeEach, expect, test, vi } from "vitest";
import type { AppState, OpenedWorkspace } from "../../../shared/api/index.ts";
import * as api from "../../../shared/api/index.ts";
import {
  createWorkspace,
  serializeDocument,
} from "../../../shared/ui-spec/index.ts";
import {
  leaveToStart,
  openLastWorkspace,
  openWorkspaceAt,
  watchOpenRequests,
} from "./open.ts";
import { sessionNow, workspaceStore } from "./store.ts";

vi.mock("../../../shared/api/index.ts", async (original) => ({
  ...(await original<typeof api>()),
  closeWorkspace: vi.fn(async () => {}),
  listFonts: vi.fn(async () => ({ fonts: [], problems: [] })),
  loadAppState: vi.fn(),
  onOpenRequested: vi.fn(async () => () => {}),
  openWorkspace: vi.fn(),
  takeOpenRequest: vi.fn(async () => null),
}));

const opened = (path: string): OpenedWorkspace => ({
  path,
  workspace: {
    ref: { kind: "workspace" },
    hash: "h",
    modifiedAt: 1,
    text: serializeDocument(createWorkspace("회사")),
  },
  projects: [],
  files: [],
  problems: [],
});

beforeEach(() => {
  vi.mocked(api.openWorkspace).mockReset();
  vi.mocked(api.openWorkspace).mockImplementation(async (path) => opened(path));
  vi.mocked(api.loadAppState).mockResolvedValue({
    recentWorkspaces: [],
    lastWorkspacePath: "/work/last",
  } as unknown as AppState);
  workspaceStore.setState({
    view: { phase: "start" },
    lock: null,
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
  expect(sessionNow()?.path).toBe("/work/clicked");
  expect(api.openWorkspace).toHaveBeenCalledTimes(1);
});

test("켜져 있을 때 두 번 누르면 바꿔 열고, 이미 연 것이면 그대로 둔다", async () => {
  await openWorkspaceAt("/work/last");
  await doubleClick("/work/clicked");
  expect(sessionNow()?.path).toBe("/work/clicked");
  await doubleClick("/work/clicked");
  expect(api.openWorkspace).toHaveBeenCalledTimes(2);
});

test("바꿀 수 없는 동안에는 열지 않고 이유를 알린다", async () => {
  await openWorkspaceAt("/work/last");
  workspaceStore.setState({
    lock: { switching: "검수 중에는 바꿀 수 없습니다", deleting: "" },
  });
  await doubleClick("/work/clicked");
  expect(sessionNow()?.path).toBe("/work/last");
  expect(workspaceStore.getState().alert).toBe("검수 중에는 바꿀 수 없습니다");
  await leaveToStart();
  expect(sessionNow()?.path).toBe("/work/last");
});

test("첫 화면으로 돌아가면 워크스페이스를 닫는다", async () => {
  await openWorkspaceAt("/work/last");
  await leaveToStart();
  expect(workspaceStore.getState().view).toEqual({ phase: "start" });
  expect(api.closeWorkspace).toHaveBeenCalled();
});
