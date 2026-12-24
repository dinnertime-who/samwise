import { expect, test, vi } from "vitest";
import type { OpenedWorkspace } from "../../../shared/api/index.ts";
import * as api from "../../../shared/api/index.ts";
import {
  createComponent,
  createProject,
  createWorkspace,
  serializeDocument,
} from "../../../shared/ui-spec/index.ts";
import { rereadWorkspace } from "./changes.ts";
import { editDocument } from "./edit.ts";
import { editor } from "./editor.ts";
import { openDocument } from "./leave.ts";
import { buildSession, deriveSession } from "./session.ts";
import { sessionNow, workspaceStore } from "./store.ts";

vi.mock("../../../shared/api/index.ts", async (original) => ({
  ...(await original<typeof api>()),
  reloadWorkspace: vi.fn(),
  saveSpec: vi.fn(),
}));

test("saves the edit and then closes the project whose manifest broke", async () => {
  const project = createProject("관리자 웹");
  const button = createComponent({
    name: "버튼",
    category: "",
    type: "Button",
  });
  const ref = {
    kind: "component" as const,
    projectId: project.id,
    id: button.id,
  };
  const file = (at: api.SpecRef, text: string) => ({
    ref: at,
    hash: "h",
    modifiedAt: 1,
    text,
  });
  const opened: OpenedWorkspace = {
    path: "/work/spec",
    workspace: file(
      { kind: "workspace" },
      serializeDocument(createWorkspace("회사")),
    ),
    projects: [{ folder: "admin", id: project.id }],
    files: [
      file(
        { kind: "project", projectId: project.id },
        serializeDocument(project),
      ),
      file(ref, serializeDocument(button)),
    ],
    problems: [],
  };
  const built = buildSession(opened);
  if (!built.ok) throw new Error(built.error.message);
  workspaceStore.setState({
    view: {
      phase: "open",
      session: deriveSession({ ...built.session, projectId: project.id }),
    },
  });
  vi.mocked(api.reloadWorkspace).mockResolvedValue({
    ...opened,
    projects: [{ folder: "admin", id: null }],
    files: [],
    problems: [
      {
        path: "projects/admin/project.json",
        reason: "invalidJson",
        projectFolder: "admin",
      },
    ],
  });
  vi.mocked(api.saveSpec).mockResolvedValue({ hash: "next", modifiedAt: 2 });
  await openDocument(ref);
  editDocument({ ...button, name: "고친 이름" });

  await rereadWorkspace();

  expect(api.saveSpec).toHaveBeenCalledWith({
    ref,
    text: expect.stringContaining("고친 이름"),
    expectedHash: "h",
  });
  expect(sessionNow()?.projectId).toBeNull();
  expect(editor.getState().phase).toBe("closed");
});
