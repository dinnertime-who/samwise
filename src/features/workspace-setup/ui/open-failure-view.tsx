import { type ReactNode, useState } from "react";
import {
  describeError,
  forgetRecent,
  type OpenFailure,
  openWorkspaceAt,
  useWorkspace,
} from "../../../entities/workspace";
import { shortenPath } from "../../../shared/lib/display-path";
import { Button } from "../../../shared/ui";
import { locateWorkspace } from "../model/locate-workspace";
import { AddWorkspaceDialog } from "./add-workspace-dialog";
import { CreateWorkspaceDialog } from "./create-workspace-dialog";

/** 열지 못한 이유와 다음에 할 일. */
export function OpenFailureView({
  failure,
  onDone,
}: {
  failure: OpenFailure;
  /** 다음에 할 일을 골랐을 때. 창으로 띄웠으면 닫는다. */
  onDone?: () => void;
}) {
  const { path, error, issues } = failure;
  const listed = useWorkspace((state) =>
    state.recent.some((recent) => recent.path === path),
  );
  const [dialog, setDialog] = useState<"create" | "add" | null>(null);
  const described = describeError(error);
  const { message } = described;
  // 최근 목록에 없는 폴더에는 '폴더 찾기' 버튼이 없다.
  const next =
    error.code === "folderMissing" && !listed
      ? "옮긴 워크스페이스를 '워크스페이스 추가'로 골라 주세요"
      : described.next;
  const issue = issues[0];

  const run = (action: () => Promise<unknown>) => async () => {
    await action();
    onDone?.();
  };
  const closeDialog = () => {
    setDialog(null);
    onDone?.();
  };
  const another = (
    <Button onClick={() => setDialog("add")}>워크스페이스 추가</Button>
  );

  const actions: Partial<Record<typeof error.code, ReactNode>> = {
    notWorkspace: (
      <>
        <Button onClick={() => setDialog("create")}>여기에 만들기</Button>
        {another}
      </>
    ),
    folderMissing: listed ? (
      <>
        <Button onClick={run(() => locateWorkspace(path))}>폴더 찾기</Button>
        <Button onClick={run(() => forgetRecent(path))}>목록에서 빼기</Button>
      </>
    ) : (
      another
    ),
    differentWorkspace: (
      <Button onClick={run(() => openWorkspaceAt(path))}>이 폴더 열기</Button>
    ),
  };

  return (
    <div role="alert">
      <p className="font-semibold text-actual">{message}</p>
      <p className="break-all text-muted-foreground">{shortenPath(path)}</p>
      {issue && (
        <p className="break-all">
          틀린 위치: workspace.samwise의 {issue.path || "맨 바깥"} (
          {issue.message})
        </p>
      )}
      <p className="mt-1">{next}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {actions[error.code] ?? (
          <>
            <Button onClick={run(() => openWorkspaceAt(path))}>
              다시 열기
            </Button>
            {another}
          </>
        )}
      </div>
      {dialog === "create" && (
        <CreateWorkspaceDialog here={path} onClose={closeDialog} />
      )}
      {dialog === "add" && <AddWorkspaceDialog onClose={closeDialog} />}
    </div>
  );
}
