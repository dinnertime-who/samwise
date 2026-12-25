import { useLayoutEffect, useState } from "react";
import type { ElementPath } from "../../../../shared/ui-spec";
import type { SpecFrameHandle } from "../../../../shared/ui-spec/render";
import type { Frame, Space } from "./space.ts";

/** 고른 요소와 마우스를 올린 요소가 화면에서 있는 자리 */
export type Marks = {
  selected: { path: ElementPath; frame: Frame }[];
  hover: Frame | null;
};

const NONE: Marks = { selected: [], hover: null };

/** 다시 그리거나, 크기가 바뀌거나, 글꼴이 늦게 오면 다시 잰다. */
export function useMarks(
  {
    selection,
    hover,
  }: { selection: readonly ElementPath[]; hover: ElementPath | null },
  handle: SpecFrameHandle | null,
  space: () => Space | null,
): Marks {
  const [marks, setMarks] = useState(NONE);

  // 그릴 때마다 다시 잰다. 요소의 값, 배율, 옮긴 자리 가운데 무엇이 바뀌어도 자리가 달라진다.
  useLayoutEffect(() => {
    if (!handle) return;
    const measure = () => {
      const now = space();
      if (!now) return;
      const next: Marks = {
        selected: selection.flatMap((path) => {
          const frame = now.frameOf(path);
          return frame ? [{ path, frame }] : [];
        }),
        hover: hover === null ? null : now.frameOf(hover),
      };
      setMarks((last) =>
        JSON.stringify(last) === JSON.stringify(next) ? last : next,
      );
    };
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(handle.host);
    const changed = new MutationObserver(measure);
    changed.observe(handle.root, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    document.fonts.addEventListener("loadingdone", measure);
    return () => {
      resized.disconnect();
      changed.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
    };
  });

  return marks;
}
