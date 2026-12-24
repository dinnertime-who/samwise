import { beforeEach, describe, expect, test, vi } from "vitest";
import type { SpecFile, SpecRef } from "../../../shared/api/index.ts";
import * as api from "../../../shared/api/index.ts";
import {
  type AnyDocument,
  createProject,
  createRole,
  createScenario,
  createWorkspace,
  serializeDocument,
} from "../../../shared/ui-spec/index.ts";
import { refKey } from "../lib/ref-key.ts";
import { editDocument } from "./edit.ts";
import { editor } from "./editor.ts";
import { closeDocument, openDocument } from "./leave.ts";
import { createRoleFile, trashRole, updateRole } from "./roles.ts";
import { buildSession, deriveSession } from "./session.ts";
import { sessionNow, workspaceStore } from "./store.ts";

vi.mock("../../../shared/api/index.ts", async (original) => ({
  ...(await original<typeof api>()),
  reloadWorkspace: vi.fn(),
  saveSpec: vi.fn(),
  trashSpec: vi.fn(),
}));

const project = createProject("관리자 웹");
const scenario = createScenario({ name: "로그인" });
const role = createRole("관리자");
const scenarioRef: SpecRef = {
  kind: "scenario",
  projectId: project.id,
  id: scenario.id,
};
const roleRef: SpecRef = { kind: "role", projectId: project.id, id: role.id };

let disk: Map<string, SpecFile>;

function write(ref: SpecRef, document: AnyDocument): SpecFile {
  const text = serializeDocument(document);
  const file = { ref, hash: `hash:${text}`, modifiedAt: 1, text };
  disk.set(refKey(ref), file);
  return file;
}

function opened() {
  return {
    path: "/work/spec",
    workspace: write({ kind: "workspace" }, createWorkspace("회사")),
    projects: [{ folder: "admin", id: project.id }],
    files: [...disk.values()].filter(({ ref }) => ref.kind !== "workspace"),
    problems: [],
  };
}

beforeEach(async () => {
  closeDocument();
  disk = new Map();
  write({ kind: "project", projectId: project.id }, project);
  write(scenarioRef, scenario);
  const built = buildSession(opened());
  if (!built.ok) throw new Error(built.error.message);
  workspaceStore.setState({
    alert: null,
    view: {
      phase: "open",
      session: deriveSession({ ...built.session, projectId: project.id }),
    },
  });
  vi.mocked(api.reloadWorkspace).mockImplementation(async () => opened());
  vi.mocked(api.saveSpec).mockImplementation(
    async ({ ref, text, expectedHash }) => {
      const current = disk.get(refKey(ref))?.hash ?? null;
      if (current !== expectedHash) {
        throw { code: "fileChanged", message: "바뀜" };
      }
      const saved = { hash: `hash:${text}`, modifiedAt: 2 };
      disk.set(refKey(ref), { ref, text, ...saved });
      return saved;
    },
  );
  vi.mocked(api.trashSpec).mockImplementation(async ({ ref }) => {
    disk.delete(refKey(ref));
  });
  await openDocument(scenarioRef);
});

const saved = () => sessionNow()?.documents.get(refKey(roleRef))?.document;

const history = () => {
  const state = editor.getState();
  return state.phase === "editing"
    ? { id: state.draft.document.id, past: state.past.length }
    : null;
};

describe("권한 파일", () => {
  test("만들고 고치고 지워도 연 시나리오와 되돌리기 기록은 그대로다", async () => {
    editDocument({ ...scenario, name: "관리자 로그인" });
    const before = history();

    await createRoleFile(project.id, role);
    await updateRole(project.id, role.id, { name: "총관리자" });
    expect(await trashRole(project.id, role.id)).toBeNull();

    expect(history()).toEqual(before);
    expect(saved()).toBeUndefined();
  });

  test("이어서 고친 두 값이 모두 남는다", async () => {
    await createRoleFile(project.id, role);

    await Promise.all([
      updateRole(project.id, role.id, { name: "총관리자" }),
      updateRole(project.id, role.id, { accountName: "admin" }),
    ]);

    expect(saved()).toMatchObject({ name: "총관리자", accountName: "admin" });
  });

  test("밖에서 바뀌었으면 덮어쓰지 않고 다시 읽는다", async () => {
    await createRoleFile(project.id, role);
    write(roleRef, { ...role, name: "밖에서 고친 이름" });

    await expect(
      updateRole(project.id, role.id, { accountName: "admin" }),
    ).rejects.toMatchObject({ code: "fileChanged" });

    expect(saved()?.name).toBe("밖에서 고친 이름");
  });

  test("저장 전인 시나리오가 고른 권한은 지우지 않는다", async () => {
    await createRoleFile(project.id, role);
    editDocument({ ...scenario, roleId: role.id });

    expect(await trashRole(project.id, role.id)).not.toBeNull();

    expect(api.trashSpec).not.toHaveBeenCalledWith(
      expect.objectContaining({ ref: roleRef }),
    );
  });
});
