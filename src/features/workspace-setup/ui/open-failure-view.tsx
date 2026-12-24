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
import { locateWorkspace, openFolder } from "../model/open-folder";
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
  const [creating, setCreating] = useState(false);
  const described = describeError(error);
  const { message } = described;
  // 최근 목록에 없는 폴더에는 '폴더 찾기' 버튼이 없다.
  const next =
    error.code === "folderMissing" && !listed
      ? "옮긴 폴더를 '다른 폴더 고르기'로 골라 주세요"
      : described.next;
  const issue = issues[0];

  const run = (action: () => Promise<unknown>) => async () => {
    await action();
    onDone?.();
  };
  const another = (
    <Button size="lg" onClick={run(openFolder)}>
      다른 폴더 고르기
    </Button>
  );

  const actions: Partial<Record<typeof error.code, ReactNode>> = {
    notWorkspace: (
      <>
        <Button size="lg" onClick={() => setCreating(true)}>
          여기에 만들기
        </Button>
        {another}
      </>
    ),
    folderMissing: listed ? (
      <>
        <Button size="lg" onClick={run(() => locateWorkspace(path))}>
          폴더 찾기
        </Button>
        <Button size="lg" onClick={run(() => forgetRecent(path))}>
          목록에서 빼기
        </Button>
      </>
    ) : (
      another
    ),
    differentWorkspace: (
      <Button size="lg" onClick={run(() => openWorkspaceAt(path))}>
        이 폴더 열기
      </Button>
    ),
  };

  return (
    <div role="alert">
      <p className="font-semibold text-actual">{message}</p>
      <p className="break-all text-sub">{shortenPath(path)}</p>
      {issue && (
        <p className="break-all">
          틀린 위치: samwise.json의 {issue.path || "맨 바깥"} ({issue.message})
        </p>
      )}
      <p className="mt-1">{next}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {actions[error.code] ?? (
          <>
            <Button size="lg" onClick={run(() => openWorkspaceAt(path))}>
              다시 열기
            </Button>
            {another}
          </>
        )}
      </div>
      {creating && (
        <CreateWorkspaceDialog
          here={path}
          onClose={() => {
            setCreating(false);
            onDone?.();
          }}
        />
      )}
    </div>
  );
}
