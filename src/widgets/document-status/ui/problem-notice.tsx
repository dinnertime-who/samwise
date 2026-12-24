import { useState } from "react";
import {
  duplicateComponents,
  errorLine,
  problemText,
  type Session,
  showAlert,
} from "../../../entities/workspace";
import { revealWorkspace } from "../../../shared/api";
import { Button, Dialog, Notice } from "../../../shared/ui";

function rows(session: Session): { key: string; where: string; why: string }[] {
  const broken = session.problems.map((problem) => {
    const text = problemText(problem);
    return { key: `${text.where}:${text.why}`, ...text };
  });
  const duplicated = duplicateComponents(session).map((item) => ({
    key: item.id,
    where: `워크스페이스의 '${item.workspaceName}'과 프로젝트의 '${item.projectName}' (${item.id}.json)`,
    why: "컴포넌트 id가 겹쳐 열지 않습니다. 한쪽 파일을 지우거나 id를 바꿔 주세요",
  }));
  return [...broken, ...duplicated];
}

/** 열지 못한 파일. 나머지는 그대로 쓴다. */
export function ProblemNotice({ session }: { session: Session }) {
  const [open, setOpen] = useState(false);
  const list = rows(session);
  if (list.length === 0) return null;
  return (
    <>
      <Notice
        tone="error"
        message={`열지 못한 파일이 ${list.length}개 있습니다.`}
        actions={<Button onClick={() => setOpen(true)}>이유 보기</Button>}
      />
      <Dialog
        open={open}
        width={440}
        title="열지 못한 파일"
        cancelLabel="닫기"
        onClose={() => setOpen(false)}
        actions={
          <Button
            size="lg"
            onClick={() =>
              revealWorkspace().catch((error) => showAlert(errorLine(error)))
            }
          >
            폴더 보기
          </Button>
        }
      >
        <ul className="max-h-80 overflow-y-auto">
          {list.map((row) => (
            <li key={row.key} className="border-line border-t py-2">
              <p className="break-all font-semibold">{row.where}</p>
              <p className="text-sub">{row.why}</p>
            </li>
          ))}
        </ul>
      </Dialog>
    </>
  );
}
