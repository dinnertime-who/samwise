import { useEffect, useRef } from "react";
import { inOverlay } from "../../../shared/lib/overlay";
import { useMediaQuery } from "../../../shared/lib/use-media-query";

/** 창이 좁으면 목록의 Esc는 펼친 목록을 닫는 데 쓴다. */
const NARROW = "(max-width: 1199px)";

/** 작업 영역과 목록에서, 선택한 것이 없을 때 누른 Esc는 화면을 나간다. */
export function useLeaveKey(selected: boolean, onLeave: () => void) {
  const narrow = useMediaQuery(NARROW);
  const latest = useRef({ selected, onLeave });
  latest.current = { selected, onLeave };
  useEffect(() => {
    const areas = narrow ? "main" : 'main, [role="tree"]';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || latest.current.selected) return;
      const target = event.target as Element;
      if (inOverlay(target) || target.closest("input, textarea")) return;
      if (!target.closest(areas)) return;
      event.preventDefault();
      event.stopPropagation();
      latest.current.onLeave();
    };
    // 요소를 다루는 키보다 먼저, 누르기 전의 선택을 보고 정한다.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [narrow]);
}
