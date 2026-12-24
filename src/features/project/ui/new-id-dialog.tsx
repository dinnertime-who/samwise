import { useState } from "react";
import { errorLine, giveNewProjectId } from "../../../entities/workspace";
import { Button, Dialog } from "../../../shared/ui";

/** id가 겹친 프로젝트 폴더 하나에 새 id를 준다. */
export function NewIdDialog({
  folder,
  onClose,
}: {
  folder: string;
  onClose: () => void;
}) {
  const [failure, setFailure] = useState<string | null>(null);

  const give = async () => {
    setFailure(null);
    try {
      await giveNewProjectId(folder);
      onClose();
    } catch (error) {
      setFailure(errorLine(error));
    }
  };

  return (
    <Dialog
      open
      title="새 id 만들기"
      onClose={onClose}
      actions={
        <Button variant="primary" onClick={give}>
          새 id 만들기
        </Button>
      }
    >
      <p>projects/{folder} 폴더의 프로젝트에 새 id를 만듭니다.</p>
      <p className="mt-1 text-muted-foreground">
        새 id를 만든 쪽은 검수 결과, 확인 기록, 비밀번호 없이 시작합니다.
      </p>
      {failure && (
        <p role="alert" className="mt-2 text-actual">
          {failure}
        </p>
      )}
    </Dialog>
  );
}
