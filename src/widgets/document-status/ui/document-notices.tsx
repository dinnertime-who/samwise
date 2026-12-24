import { useState } from "react";
import {
  type CloseNotice,
  dismissAlert,
  REASON_TEXT,
  useWorkspace,
} from "../../../entities/workspace";
import { Button, Notice } from "../../../shared/ui";
import { fileName } from "../model/names";
import { ConflictNotice, reveal } from "./conflict-notice";
import { ProblemNotice } from "./problem-notice";

function ClosedNotice({ notice }: { notice: CloseNotice }) {
  const [dismissed, setDismissed] = useState<CloseNotice | null>(null);
  if (dismissed === notice) return null;
  const name = fileName(notice.ref);
  let message = `${name} 파일이 앱 밖에서 지워져 닫았습니다.`;
  if (notice.reason === "broken") {
    const { reason } = notice.outside;
    const why =
      reason === "invalidDocument"
        ? "형식에 맞지 않습니다"
        : REASON_TEXT[reason];
    message = `${name} 파일을 읽을 수 없어 닫았습니다. ${why}.`;
  }
  return (
    <Notice
      tone="error"
      message={message}
      actions={
        <>
          {notice.reason === "broken" && (
            <Button onClick={() => reveal(notice.ref)}>폴더 보기</Button>
          )}
          <Button onClick={() => setDismissed(notice)}>닫기</Button>
        </>
      }
    />
  );
}

/** 작업 영역 위의 알림 줄. */
export function DocumentNotices() {
  const view = useWorkspace((state) => state.view);
  const editing = useWorkspace((state) => state.editing);
  const alert = useWorkspace((state) => state.alert);
  return (
    <>
      {editing.phase === "editing" && editing.save.type === "conflict" && (
        <ConflictNotice editing={editing} outside={editing.save.outside} />
      )}
      {editing.phase === "closed" && editing.notice && (
        <ClosedNotice notice={editing.notice} />
      )}
      {alert && (
        <Notice
          tone="error"
          message={alert}
          actions={<Button onClick={dismissAlert}>닫기</Button>}
        />
      )}
      {view.phase === "open" && <ProblemNotice session={view.session} />}
    </>
  );
}
