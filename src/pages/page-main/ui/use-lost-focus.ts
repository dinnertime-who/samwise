import { type RefObject, useEffect, useRef } from "react";
import type { Id } from "../../../shared/ui-spec";
import type { PageFlowHandle } from "../../../widgets/page-flow";

const workArea = () => document.querySelector<HTMLElement>("main")?.focus();

/**
 * 초점이 `body`로 빠지지 않게 한다. 캔버스에서 페이지를 지우면 그 자리의 다음 페이지에,
 * 열어 둔 것이 없어진 채 돌아왔으면 작업 영역에 둔다.
 */
export function useLostFocus(
  flow: RefObject<PageFlowHandle | null>,
  pages: readonly { id: Id }[] | undefined,
  returnedEmpty: boolean,
) {
  useEffect(() => {
    if (returnedEmpty && document.activeElement === document.body) workArea();
  }, [returnedEmpty]);

  const before = useRef<Id[]>([]);
  useEffect(() => {
    const ids = pages?.map((page) => page.id) ?? [];
    const gone = before.current.findIndex((id) => !ids.includes(id));
    before.current = ids;
    if (gone < 0) return;
    // 지우기 창이 닫힌 뒤에 본다.
    const timer = setTimeout(() => {
      if (document.activeElement !== document.body) return;
      const next = ids[Math.min(gone, ids.length - 1)];
      if (next) flow.current?.reveal(next, { focus: true });
      else workArea();
    });
    return () => clearTimeout(timer);
  }, [flow, pages]);
}
