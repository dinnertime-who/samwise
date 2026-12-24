import {
  type Editing,
  errorLine,
  REASON_TEXT,
  resolveConflict,
  type SaveStatus,
  showAlert,
} from "../../../entities/workspace";
import { revealSpec } from "../../../shared/api";
import { Button, Notice } from "../../../shared/ui";
import { documentName } from "../model/names";

type Conflict = Extract<SaveStatus, { type: "conflict" }>;

export function reveal(ref: Editing["ref"]): void {
  revealSpec(ref).catch((error) => showAlert(errorLine(error)));
}

/** 밖의 내용과 겹쳤을 때 고를 것. */
export function ConflictNotice({
  editing,
  outside,
}: {
  editing: Editing;
  outside: Conflict["outside"];
}) {
  const name = documentName(editing);
  if (outside.kind === "changed") {
    return (
      <Notice
        tone="error"
        message={`${name}이 앱 밖에서 바뀌어 자동 저장을 멈췄습니다.`}
        actions={
          <>
            <Button onClick={() => resolveConflict("loadOutside")}>
              밖의 내용 불러오기
            </Button>
            <Button onClick={() => resolveConflict("keepMine")}>
              내 내용으로 저장
            </Button>
          </>
        }
      />
    );
  }
  if (outside.kind === "deleted") {
    return (
      <Notice
        tone="error"
        message={`${name}이 앱 밖에서 지워졌습니다.`}
        actions={
          <>
            <Button onClick={() => resolveConflict("saveAgain")}>
              다시 저장
            </Button>
            <Button onClick={() => resolveConflict("close")}>닫기</Button>
          </>
        }
      />
    );
  }
  const issue = outside.issues[0];
  const why =
    outside.reason === "invalidDocument"
      ? `형식에 맞지 않습니다${issue ? ` (${issue.path}: ${issue.message})` : ""}`
      : REASON_TEXT[outside.reason];
  return (
    <Notice
      tone="error"
      message={`밖에서 바뀐 ${name}을 읽을 수 없습니다. ${why}. 파일을 고치면 다시 고를 수 있습니다.`}
      actions={
        <>
          <Button onClick={() => reveal(editing.ref)}>폴더 보기</Button>
          {outside.hash !== null && (
            <Button onClick={() => resolveConflict("keepMine")}>
              내 내용으로 저장
            </Button>
          )}
        </>
      }
    />
  );
}
