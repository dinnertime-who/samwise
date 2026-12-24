import type { ReactNode } from "react";
import { IconRail, type Section } from "./icon-rail";
import { TitleBar } from "./title-bar";
import { useFlyout } from "./use-flyout";

export type { Section };

type AppShellProps = {
  /** 창 제목줄 가운데. '워크스페이스 / 프로젝트' 자리 */
  titleCenter?: ReactNode;
  /** 창 제목줄 오른쪽. 저장 상태와 도움말 자리 */
  titleRight?: ReactNode;
  /** 주면 아이콘 메뉴를 둔다. 첫 화면은 주지 않는다. */
  section?: Section;
  onSectionChange?: (section: Section) => void;
  /** 폭 240. 안의 스크롤과 위아래 나눔은 내용이 정한다. */
  list?: ReactNode;
  /** 작업 영역과 패널 위의 화면 제목줄(높이 48) */
  header?: ReactNode;
  /** 작업 영역 위의 알림 줄 */
  notice?: ReactNode;
  /** 폭 288 */
  panel?: ReactNode;
  /** 작업 영역 위에 떠 있는 것. 자리는 스스로 정한다. */
  floating?: ReactNode;
  /** 작업 영역 */
  children: ReactNode;
};

export function AppShell({
  titleCenter,
  titleRight,
  section,
  onSectionChange,
  list,
  header,
  notice,
  panel,
  floating,
  children,
}: AppShellProps) {
  const flyout = useFlyout();

  return (
    <div className="flex h-full flex-col">
      <TitleBar center={titleCenter} right={titleRight} />
      <div className="relative flex min-h-0 flex-1">
        {section && (
          <div ref={flyout.rail} className="flex">
            <IconRail
              current={section}
              onSelect={(next) => {
                // 좁은 창에서 지금 메뉴를 다시 누르는 것은 목록을 여닫는 일이다.
                if (next !== section || !flyout.narrow) {
                  onSectionChange?.(next);
                }
                if (flyout.narrow) flyout.toggle(next === section);
              }}
            />
          </div>
        )}
        {list && (!flyout.narrow || flyout.open) && (
          <aside
            ref={flyout.list}
            aria-label="목록"
            data-tour="list"
            onBlur={flyout.onBlur}
            className={`flex w-60 shrink-0 flex-col border-border border-r bg-background ${flyout.narrow ? "absolute inset-y-0 left-16 z-10" : ""}`}
          >
            {list}
          </aside>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {header && (
            <div className="flex h-12 shrink-0 items-center gap-2.5 border-border border-b px-4">
              {header}
            </div>
          )}
          {notice}
          <div className="flex min-h-0 flex-1">
            <div className="relative flex min-w-0 flex-1 flex-col">
              <main
                aria-label="작업 영역"
                data-tour="canvas"
                // 조작 요소가 없는 캔버스도 Tab 으로 닿고 키보드로 굴릴 수 있어야 한다.
                // biome-ignore lint/a11y/noNoninteractiveTabindex: 영역 사이 이동
                tabIndex={0}
                className={`relative min-h-0 min-w-0 flex-1 overflow-auto focus-visible:-outline-offset-2 ${section ? "bg-canvas" : "bg-background"}`}
              >
                {children}
              </main>
              {floating}
            </div>
            {panel && (
              <aside
                aria-label="패널"
                data-tour="panel"
                // biome-ignore lint/a11y/noNoninteractiveTabindex: 영역 사이 이동
                tabIndex={0}
                // relative 가 없으면 화면 읽기 프로그램용 숨은 글자가 창의 높이를 늘려, 안에서 굴릴 때
                // 앱 전체가 함께 밀린다.
                className="relative w-72 shrink-0 overflow-y-auto border-border border-l bg-background focus-visible:-outline-offset-2"
              >
                {panel}
              </aside>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
