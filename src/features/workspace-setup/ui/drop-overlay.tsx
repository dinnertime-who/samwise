import { Icon } from "../../../shared/ui";

/** 끌어온 폴더를 놓을 자리. 가장 가까운 `relative` 요소를 덮는다. */
export function DropOverlay() {
  return (
    <div
      role="status"
      className="pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-design bg-background/95 text-center"
    >
      <Icon name="folder" size={20} className="mb-1 text-muted-foreground" />
      <span className="font-semibold">폴더를 놓아 워크스페이스 추가</span>
      <span className="text-muted-foreground text-xs">
        워크스페이스 폴더, git 저장소, workspace.samwise 파일
      </span>
    </div>
  );
}
