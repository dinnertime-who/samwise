import { beforeEach, describe, expect, test, vi } from "vitest";
import type {
  OpenedWorkspace,
  SpecFile,
  SpecRef,
} from "../../../shared/api/index.ts";
import * as api from "../../../shared/api/index.ts";
import {
  type AnyDocument,
  createComponent,
  createComponentRef,
  createPage,
  createProject,
  createScenario,
  createStep,
  createWorkspace,
  serializeDocument,
} from "../../../shared/ui-spec/index.ts";
import { refKey } from "../lib/ref-key.ts";
import { moveComponents, trashComponent, trashPage } from "./components.ts";
import { editDocument } from "./edit.ts";
import { editor } from "./editor.ts";
import { closeDocument, openDocument } from "./leave.ts";
import { buildSession, deriveSession } from "./session.ts";
import { sessionNow, workspaceStore } from "./store.ts";

vi.mock("../../../shared/api/index.ts", async (original) => ({
  ...(await original<typeof api>()),
  moveComponent: vi.fn(),
  reloadWorkspace: vi.fn(),
  saveSpec: vi.fn(),
  trashSpec: vi.fn(),
}));

const project = createProject("관리자 웹");
const button = createComponent({ name: "버튼", category: "", type: "Button" });
const card = createComponent({ name: "카드", category: "", type: "Container" });
card.spec.elements[card.spec.root].children = ["inner"];
card.spec.elements.inner = createComponentRef(button.id);

const own = (id: string): SpecRef => ({
  kind: "component",
  projectId: project.id,
  id,
});
const shared = (id: string): SpecRef => ({
  kind: "component",
  projectId: null,
  id,
});

/** 디스크에 있는 파일 */
let disk: Map<string, SpecFile>;
/** 앱이 파일에 한 일의 차례 */
let done: string[];

function write(ref: SpecRef, document: AnyDocument): SpecFile {
  const text = serializeDocument(document);
  const file = { ref, hash: `hash:${text}`, modifiedAt: 1, text };
  disk.set(refKey(ref), file);
  return file;
}

function opened(): OpenedWorkspace {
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
  done = [];
  write({ kind: "project", projectId: project.id }, project);
  write(own(button.id), button);
  write(own(card.id), card);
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
  vi.mocked(api.saveSpec).mockImplementation(async ({ ref, text }) => {
    done.push(`save ${refKey(ref)}`);
    const saved = { hash: `hash:${text}`, modifiedAt: 2 };
    disk.set(refKey(ref), { ref, text, ...saved });
    return saved;
  });
  vi.mocked(api.moveComponent).mockImplementation(async (request) => {
    const from = own(request.id);
    const file = disk.get(refKey(from));
    if (file?.hash !== request.expectedHash) throw new Error("해시가 다릅니다");
    done.push(`move ${request.id}`);
    disk.delete(refKey(from));
    const moved = { ...file, ref: shared(request.id) };
    disk.set(refKey(moved.ref), moved);
    return moved;
  });
  vi.mocked(api.trashSpec).mockImplementation(async ({ ref }) => {
    done.push(`trash ${refKey(ref)}`);
    disk.delete(refKey(ref));
  });
  await openDocument(own(card.id));
});

const openRef = () => {
  const state = editor.getState();
  return state.phase === "editing" ? state.ref : null;
};

const documentAt = (ref: SpecRef) =>
  sessionNow()?.documents.get(refKey(ref))?.document;

describe("옮기기와 지우기", () => {
  test("고친 것을 옛 자리에 저장한 뒤 안에 든 것부터 옮기고 새 자리를 연다", async () => {
    editDocument({ ...card, name: "로그인 카드" });

    const ok = await moveComponents({ ids: [button.id, card.id], to: null });

    expect(ok).toBe(true);
    expect(done).toEqual([
      `save ${refKey(own(card.id))}`,
      `move ${button.id}`,
      `move ${card.id}`,
    ]);
    expect(openRef()).toEqual(shared(card.id));
    expect(documentAt(shared(card.id))?.name).toBe("로그인 카드");
    expect(documentAt(own(card.id))).toBeUndefined();
  });

  test("도중에 멈추면 옮긴 것은 새 자리에, 남은 것은 연 채로 보이고 이유를 알린다", async () => {
    const move = vi.mocked(api.moveComponent).getMockImplementation();
    vi.mocked(api.moveComponent).mockImplementation(async (request) => {
      if (request.id === card.id || !move) {
        throw { code: "writeFailed", message: "쓰지 못함" };
      }
      return move(request);
    });

    const ok = await moveComponents({ ids: [button.id, card.id], to: null });

    expect(ok).toBe(false);
    expect(documentAt(shared(button.id))).toBeDefined();
    expect(openRef()).toEqual(own(card.id));
    expect(workspaceStore.getState().alert).toContain("2개 중 1개만");
  });

  test("다시 읽었을 때 쓰는 곳이 생겼으면 지우지 않고 다시 연다", async () => {
    const page = createPage({ name: "로그인" });
    page.spec.elements[page.spec.root].children = ["used"];
    page.spec.elements.used = createComponentRef(card.id);
    write({ kind: "page", projectId: project.id, id: page.id }, page);

    const ok = await trashComponent({
      kind: "component",
      projectId: project.id,
      id: card.id,
    });

    expect(ok).toBe(false);
    expect(done).toEqual([]);
    expect(openRef()).toEqual(own(card.id));
  });

  test("지우면 문서를 닫고 목록에서 뺀다", async () => {
    const ok = await trashComponent({
      kind: "component",
      projectId: project.id,
      id: card.id,
    });

    expect(ok).toBe(true);
    expect(openRef()).toBeNull();
    expect(documentAt(own(card.id))).toBeUndefined();
  });
});

describe("페이지 지우기", () => {
  test("그 사이 시나리오가 지나게 됐으면 지우지 않는다", async () => {
    const page = createPage({ name: "로그인" });
    const ref = {
      kind: "page" as const,
      projectId: project.id,
      id: page.id,
    };
    write(ref, page);
    const scenario = createScenario({ name: "관리자 로그인" });
    scenario.steps.push(createStep(page.id));
    write(
      { kind: "scenario", projectId: project.id, id: scenario.id },
      scenario,
    );

    const ok = await trashPage(ref);

    expect(ok).toBe(false);
    expect(done).toEqual([]);
  });
});
