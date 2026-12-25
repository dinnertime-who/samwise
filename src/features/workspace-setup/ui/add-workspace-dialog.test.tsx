// @vitest-environment happy-dom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as workspace from "../../../entities/workspace";
import * as api from "../../../shared/api";
import { AddByDrop } from "./add-by-drop";
import { AddWorkspaceDialog } from "./add-workspace-dialog";

vi.mock("../../../shared/api", async (original) => ({
  ...(await original<typeof api>()),
  chooseFolder: vi.fn(),
  checkFolder: vi.fn(),
  defaultWorkspaceParent: vi.fn(async () => "/home/me/Samwise"),
  onFileDrag: vi.fn(async () => () => {}),
}));

vi.mock("../../../entities/workspace", async (original) => ({
  ...(await original<typeof workspace>()),
  createNewWorkspace: vi.fn(),
  getSession: vi.fn(() => null),
  openWorkspaceAt: vi.fn(),
}));

const COMPANY = { path: "/work/company", name: "회사 명세" };

beforeEach(() => {
  vi.mocked(api.onFileDrag).mockClear();
  vi.mocked(api.checkFolder).mockReset();
  vi.mocked(api.chooseFolder).mockReset();
  vi.mocked(workspace.openWorkspaceAt).mockReset();
  vi.mocked(workspace.createNewWorkspace).mockReset();
  vi.mocked(workspace.getSession).mockReturnValue(null);
});
afterEach(cleanup);

type Check = Awaited<ReturnType<typeof api.checkFolder>>;

/** 고르기 창에서 고를 폴더와, 그 폴더가 무엇인지. */
function willPick(check: Check): void {
  vi.mocked(api.chooseFolder).mockResolvedValueOnce(check.path);
  vi.mocked(api.checkFolder).mockResolvedValueOnce(check);
}

function openDialog() {
  const onClose = vi.fn();
  render(<AddWorkspaceDialog onClose={onClose} />);
  return onClose;
}

function press(name: string | RegExp): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

function fill(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

test("워크스페이스인 폴더를 고르면 묻지 않고 연다", async () => {
  const onClose = openDialog();
  willPick({ kind: "workspace", path: COMPANY.path });
  press(/^폴더 고르기/);
  await waitFor(() =>
    expect(workspace.openWorkspaceAt).toHaveBeenCalledWith(COMPANY.path),
  );
  expect(onClose).toHaveBeenCalledOnce();
});

test("이미 연 워크스페이스를 고르면 다시 열지 않고 창만 닫는다", async () => {
  vi.mocked(workspace.getSession).mockReturnValue({
    path: COMPANY.path,
  } as ReturnType<typeof workspace.getSession>);
  const onClose = openDialog();
  willPick({ kind: "workspace", path: COMPANY.path });
  press(/^폴더 고르기/);
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(workspace.openWorkspaceAt).not.toHaveBeenCalled();
});

test("워크스페이스가 아닌 폴더를 고르면 그 폴더에 만들지 묻는다", async () => {
  const onClose = openDialog();
  willPick({ kind: "plain", path: "/work/repo" });
  press(/^폴더 고르기/);
  await screen.findByText("이 폴더에 워크스페이스 만들기");
  expect(workspace.createNewWorkspace).not.toHaveBeenCalled();

  vi.mocked(workspace.createNewWorkspace).mockResolvedValueOnce(true);
  fill("첫 프로젝트", "관리자 웹");
  press("만들기");
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(workspace.createNewWorkspace).toHaveBeenCalledWith({
    name: "repo",
    path: "/work/repo",
    projectName: "관리자 웹",
    projectFolder: "관리자 웹",
  });
});

test("워크스페이스 안의 폴더를 고르면 바깥 것만 열 수 있다", async () => {
  openDialog();
  willPick({
    kind: "inside",
    path: "/work/company/projects",
    workspaces: [COMPANY],
  });
  press(/^폴더 고르기/);
  await screen.findByText("워크스페이스 안에 있는 폴더입니다");
  expect(screen.queryByRole("button", { name: /만들기/ })).toBeNull();
  press(/회사 명세 열기/);
  expect(workspace.openWorkspaceAt).toHaveBeenCalledWith(COMPANY.path);
});

test("아래에 워크스페이스가 있으면 그것을 열거나 이 폴더에 만들 수 있다", async () => {
  openDialog();
  willPick({ kind: "contains", path: "/work", workspaces: [COMPANY] });
  press(/^폴더 고르기/);
  await screen.findByRole("button", { name: /회사 명세 열기/ });
  press("이 폴더에 새로 만들기");
  screen.getByText("이 폴더에 워크스페이스 만들기");
});

test("새로 만들 위치가 워크스페이스면 만들지 않고 열지 묻는다", async () => {
  const onClose = openDialog();
  press(/^새로 만들기/);
  fill("워크스페이스 이름", "새 명세");
  await screen.findByText("/home/me/Samwise/새 명세 폴더를 만듭니다");
  willPick({ kind: "workspace", path: COMPANY.path });
  press("위치 바꾸기");
  await screen.findByText("이미 존재하는 워크스페이스 위치입니다");

  // 취소하면 적던 것과 앞의 위치가 남는다.
  fireEvent.keyDown(screen.getByRole("button", { name: "열기" }), {
    key: "Escape",
  });
  expect(
    screen.queryByText("이미 존재하는 워크스페이스 위치입니다"),
  ).toBeNull();
  const name = screen.getByLabelText<HTMLInputElement>("워크스페이스 이름");
  expect(name.value).toBe("새 명세");
  screen.getByText("/home/me/Samwise/새 명세 폴더를 만듭니다");
  expect(onClose).not.toHaveBeenCalled();

  willPick({
    kind: "inside",
    path: `${COMPANY.path}/projects`,
    workspaces: [COMPANY],
  });
  press("위치 바꾸기");
  fireEvent.click(await screen.findByRole("button", { name: "열기" }));
  expect(workspace.openWorkspaceAt).toHaveBeenCalledWith(COMPANY.path);
  expect(onClose).toHaveBeenCalledOnce();
});

test("만들 때 같은 이름의 워크스페이스가 있으면 열지 묻는다", async () => {
  openDialog();
  press(/^새로 만들기/);
  await screen.findByRole("button", { name: "위치 바꾸기" });
  willPick({ kind: "contains", path: "/work", workspaces: [COMPANY] });
  press("위치 바꾸기");
  // 지금 위치에서 고르기 창을 연다.
  expect(api.chooseFolder).toHaveBeenLastCalledWith(
    expect.any(String),
    "/home/me/Samwise",
  );
  fill("워크스페이스 이름", "company");
  await screen.findByText("/work/company 폴더를 만듭니다");
  fill("첫 프로젝트", "관리자 웹");
  vi.mocked(workspace.createNewWorkspace).mockRejectedValueOnce({
    code: "alreadyWorkspace",
    message: `이미 워크스페이스가 있습니다: ${COMPANY.path}`,
  });
  press("만들기");
  fireEvent.click(await screen.findByRole("button", { name: "열기" }));
  expect(workspace.openWorkspaceAt).toHaveBeenCalledWith(COMPANY.path);
});

test("폴더를 고르지 않으면 그대로 있고, 읽지 못하면 이유를 보여준다", async () => {
  const onClose = openDialog();
  let cancel = (_: null) => {};
  vi.mocked(api.chooseFolder).mockReturnValueOnce(
    new Promise((resolve) => {
      cancel = resolve;
    }),
  );
  press(/^폴더 고르기/);
  // 고르기 창이 떠 있는 동안 또 눌러도 하나만 뜬다.
  press(/^폴더 고르기/);
  expect(api.chooseFolder).toHaveBeenCalledTimes(1);
  await act(async () => cancel(null));
  vi.mocked(api.chooseFolder).mockResolvedValueOnce("/work/gone");
  vi.mocked(api.checkFolder).mockRejectedValueOnce({
    code: "folderMissing",
    message: "폴더를 찾지 못했습니다: /work/gone",
  });
  press(/^폴더 고르기/);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("/work/gone");
  expect(onClose).not.toHaveBeenCalled();
});

type Drag = Parameters<Parameters<typeof api.onFileDrag>[0]>[0];

/** 앱 밖에서 끌어온다. 듣고 있는 모든 곳에 전한다. */
async function drag(event: { type: Drag["type"]; paths?: string[] }) {
  await act(async () => {
    for (const [listen] of vi.mocked(api.onFileDrag).mock.calls) {
      listen(event as Drag);
    }
  });
}

test("첫 화면에 워크스페이스를 놓으면 창 없이 연다", async () => {
  render(<AddByDrop />);
  await drag({ type: "enter", paths: [COMPANY.path] });
  screen.getByText("폴더를 놓아 워크스페이스 추가");
  vi.mocked(api.checkFolder).mockResolvedValueOnce({
    kind: "workspace",
    path: COMPANY.path,
  });
  await drag({ type: "drop", paths: [COMPANY.path] });
  await waitFor(() =>
    expect(workspace.openWorkspaceAt).toHaveBeenCalledWith(COMPANY.path),
  );
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("첫 화면에 다른 폴더를 놓으면 만들지 묻고, 그동안은 더 받지 않는다", async () => {
  render(<AddByDrop />);
  vi.mocked(api.checkFolder).mockResolvedValueOnce({
    kind: "plain",
    path: "/work/repo",
  });
  await drag({ type: "enter", paths: ["/work/repo"] });
  await drag({ type: "drop", paths: ["/work/repo"] });
  await screen.findByText("이 폴더에 워크스페이스 만들기");

  await drag({ type: "enter", paths: ["/work/other"] });
  expect(screen.queryByRole("status")).toBeNull();
  await drag({ type: "drop", paths: ["/work/other"] });
  expect(api.checkFolder).toHaveBeenCalledTimes(1);
});

test("추가 창에도 놓을 수 있고, 놓지 않고 나가면 표시만 사라진다", async () => {
  const onClose = openDialog();
  await drag({ type: "enter", paths: [COMPANY.path] });
  screen.getByRole("status");
  await drag({ type: "leave" });
  expect(screen.queryByRole("status")).toBeNull();
  vi.mocked(api.checkFolder).mockResolvedValueOnce({
    kind: "workspace",
    path: COMPANY.path,
  });
  await drag({ type: "drop", paths: [COMPANY.path] });
  await waitFor(() =>
    expect(workspace.openWorkspaceAt).toHaveBeenCalledWith(COMPANY.path),
  );
  expect(onClose).toHaveBeenCalledOnce();
});
