import { beforeEach, expect, test, vi } from "vitest";
import type { AppState, OpenedWorkspace } from "../../../shared/api/index.ts";
import * as api from "../../../shared/api/index.ts";
import {
  createWorkspace,
  serializeDocument,
} from "../../../shared/ui-spec/index.ts";
import { leaveToStart, openWorkspaceAt } from "./open.ts";
import { workspaceStore } from "./store.ts";

vi.mock("../../../shared/api/index.ts", async (original) => ({
  ...(await original<typeof api>()),
  closeWorkspace: vi.fn(async () => {}),
  listFonts: vi.fn(async () => ({ fonts: [], problems: [] })),
  loadAppState: vi.fn(),
  openWorkspace: vi.fn(),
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

test("첫 화면으로 돌아가면 워크스페이스를 닫는다", async () => {
  await openWorkspaceAt("/work/last");
  await leaveToStart();
  expect(workspaceStore.getState().view).toEqual({ phase: "start" });
  expect(api.closeWorkspace).toHaveBeenCalled();
});
