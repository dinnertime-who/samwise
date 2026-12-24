import {
  describeError,
  retrySave,
  useWorkspace,
} from "../../../entities/workspace";
import { Button, Icon, Truncate } from "../../../shared/ui";
import { fileName } from "../model/names";

/** 창 제목줄 오른쪽. 저장이 도는 동안에는 아무것도 보여주지 않는다. */
export function SaveStatusView() {
  const editing = useWorkspace((state) => state.editing);
  const save = editing.phase === "editing" ? editing.save : null;

  if (editing.phase === "editing" && save?.type === "failed") {
    const { message, next, detail } = describeError(save.error);
    // 앞부분만 보여도 할 일이 읽히게 두고, 전체는 마우스를 올리면 나온다.
    const why = [next, fileName(editing.ref), message, detail]
      .filter(Boolean)
      .join(". ");
    return (
      <span role="alert" className="flex min-w-0 items-center gap-1.5">
        <Icon name="close" size={14} className="shrink-0 text-actual" />
        <span className="shrink-0 font-semibold text-actual">저장 못 함</span>
        <Truncate text={why} className="max-w-56 text-actual" />
        <span data-tauri-drag-region="false">
          <Button size="sm" variant="text" onClick={retrySave}>
            다시 시도
          </Button>
        </span>
      </span>
    );
  }
  if (save?.type === "conflict") {
    return (
      <span role="status" className="flex items-center gap-1.5 text-actual">
        <Icon name="close" size={14} />
        저장 못 함: 밖에서 바뀜
      </span>
    );
  }
  if (save && save.type !== "saved") return null;
  return (
    <span role="status" className="flex items-center gap-1">
      <Icon name="check" size={14} />
      저장됨
    </span>
  );
}
