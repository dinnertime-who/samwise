import type { ReactNode } from "react";

/**
 * 높이 36. 빈 곳을 끌면 창이 움직이고, 버튼 같은 조작 요소는 눌린다.
 * macOS 의 신호등 단추가 왼쪽에 겹치므로 왼쪽에는 아무것도 두지 않는다.
 */
export function TitleBar({
  center,
  right,
}: {
  center?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <header
      data-tauri-drag-region="deep"
      data-tour="titlebar"
      className={`relative flex h-9 shrink-0 select-none items-center justify-end ${center ? "border-border border-b bg-sidebar" : ""}`}
    >
      <div className="absolute left-1/2 flex max-w-[calc(100%-360px)] -translate-x-1/2 items-center gap-0.5 text-muted-foreground">
        {center}
      </div>
      <div className="flex items-center gap-2 pr-2.5 text-xs text-muted-foreground">
        {right}
      </div>
    </header>
  );
}
