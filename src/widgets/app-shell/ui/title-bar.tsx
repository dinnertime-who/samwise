import type { ReactNode } from "react";

/**
 * 높이 36. 빈 곳을 끌면 창이 움직이고, 버튼 같은 조작 요소는 눌린다.
 * macOS 의 신호등 단추가 왼쪽에 겹치므로 왼쪽에는 아무것도 두지 않는다.
 */
export function TitleBar({ children }: { children?: ReactNode }) {
  return (
    <header
      data-tauri-drag-region="deep"
      className={`relative h-9 shrink-0 select-none ${children ? "border-border border-b bg-sidebar" : ""}`}
    >
      <div className="absolute inset-y-0 left-1/2 flex max-w-[calc(100%-360px)] -translate-x-1/2 items-center text-muted-foreground">
        {children}
      </div>
    </header>
  );
}
