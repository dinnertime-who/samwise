import {
  describeError,
  type LeavePrompt,
  useWorkspace,
} from "../../../entities/workspace";
import { Button, Dialog } from "../../../shared/ui";
import { documentName } from "../model/names";

const DISCARD: Record<LeavePrompt["intent"], string> = {
  switch: "저장하지 않고 바꾸기",
  document: "저장하지 않고 계속",
  close: "저장하지 않고 계속",
  lost: "저장하지 않고 계속",
};

function Reason({ error }: { error: unknown }) {
  const { next, detail } = describeError(error);
  return (
    <>
      <p className="mt-1 break-all text-actual">{detail}</p>
      <p className="mt-1">{next}</p>
    </>
  );
}

/** 저장하지 못해 문서를 떠날 수 없을 때 고른다. */
export function LeaveDialog() {
  const prompt = useWorkspace((state) => state.leavePrompt);
  const editing = useWorkspace((state) => state.editing);
  if (!prompt) return null;
  const name = editing.phase === "editing" ? documentName(editing) : "";

  if (prompt.intent !== "lost" && !prompt.error) {
    return (
      <Dialog
        open
        title="밖에서 바뀐 파일이 있습니다"
        cancelLabel="닫기"
        onClose={() => prompt.answer("cancel")}
      >
        <p>{name}에서 어느 내용을 남길지 작업 영역 위에서 먼저 골라 주세요.</p>
      </Dialog>
    );
  }

  const lost = prompt.intent === "lost";
  return (
    <Dialog
      open
      width={440}
      title={lost ? "폴더가 없어져 저장할 수 없습니다" : "저장하지 못했습니다"}
      // 없어진 폴더에서는 머무를 곳이 없어 '다시 시도'와 '계속'만 고른다.
      cancelLabel={lost ? "다시 시도" : "취소"}
      onClose={() => prompt.answer(lost ? "retry" : "cancel")}
      actions={
        <>
          <Button size="lg" onClick={() => prompt.answer("discard")}>
            {DISCARD[prompt.intent]}
          </Button>
          {!lost && (
            <Button
              size="lg"
              variant="primary"
              data-autofocus
              onClick={() => prompt.answer("retry")}
            >
              다시 시도
            </Button>
          )}
        </>
      }
    >
      <p>{name}의 고친 내용이 저장되지 않았습니다.</p>
      {prompt.error && !lost && <Reason error={prompt.error} />}
    </Dialog>
  );
}
