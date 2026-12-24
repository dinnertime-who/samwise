import { useLayoutEffect, useState } from "react";
import type { ElementPath } from "../../../shared/ui-spec";
import type { SpecFrameHandle } from "../../../shared/ui-spec/render";

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** 한 축에서 더 굴릴 거리. 이미 다 보이면 0이고, 화면보다 크면 앞을 맞춘다. */
function shift(
  [start, size]: [number, number],
  [viewStart, viewSize]: [number, number],
): number {
  const inside =
    start >= viewStart - 0.5 && start + size <= viewStart + viewSize + 0.5;
  return inside ? 0 : start - viewStart - Math.max(0, (viewSize - size) / 2);
}

/** 화면 안에서만 굴린다. `scrollIntoView`는 바깥의 작업 영역까지 굴린다. */
function show(scroller: HTMLElement, element: Element, scale: number): void {
  const at = element.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  scroller.scrollTop +=
    shift([at.top, at.height], [view.top, view.height]) / scale;
  scroller.scrollLeft +=
    shift([at.left, at.width], [view.left, view.width]) / scale;
}

/**
 * 다음에 누를 요소를 화면 안에 보이게 굴리고, `stage` 기준의 자리를 돌려준다. `step`이
 * 바뀌면 다시 잴 때까지 null이다.
 */
export function useTargetBox({
  handle,
  scroller,
  stage,
  path,
  step,
  scale,
}: {
  handle: SpecFrameHandle | null;
  scroller: HTMLElement | null;
  stage: HTMLElement | null;
  path: ElementPath | null;
  step: number;
  scale: number;
}): Box | null {
  const [measured, setMeasured] = useState<(Box & { step: number }) | null>(
    null,
  );
  useLayoutEffect(() => {
    const element = path === null ? null : handle?.find(path);
    if (!(handle && element && scroller && stage)) {
      setMeasured(null);
      return;
    }
    const measure = () => {
      const at = element.getBoundingClientRect();
      const origin = stage.getBoundingClientRect();
      setMeasured({
        step,
        left: at.left - origin.left,
        top: at.top - origin.top,
        width: at.width,
        height: at.height,
      });
    };
    const reveal = () => {
      show(scroller, element, scale);
      measure();
    };
    reveal();
    // 글꼴이 늦게 오면 페이지의 크기가 바뀐다.
    const observer = new ResizeObserver(reveal);
    observer.observe(handle.host);
    scroller.addEventListener("scroll", measure);
    return () => {
      observer.disconnect();
      scroller.removeEventListener("scroll", measure);
    };
  }, [handle, scroller, stage, path, step, scale]);
  return measured?.step === step ? measured : null;
}
