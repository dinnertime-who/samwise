import type { ReactNode } from "react";
import { TitleBar } from "./title-bar";

type AppShellProps = {
  /** 창 제목줄 가운데 */
  title?: ReactNode;
  /** 왼쪽의 아이콘 메뉴. 첫 화면은 주지 않는다. */
  rail?: ReactNode;
  /** 작업 영역 위의 알림 줄 */
  notice?: ReactNode;
  /** 작업 영역 */
  children?: ReactNode;
};

export function AppShell({ title, rail, notice, children }: AppShellProps) {
  return (
    <div className="flex h-full flex-col">
      <TitleBar>{title}</TitleBar>
      <div className="flex min-h-0 flex-1">
        {rail}
        <div className="flex min-w-0 flex-1 flex-col">
          {notice}
          <main
            aria-label="작업 영역"
            className={`relative min-h-0 flex-1 overflow-auto ${rail ? "bg-canvas" : "bg-background"}`}
          >
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
