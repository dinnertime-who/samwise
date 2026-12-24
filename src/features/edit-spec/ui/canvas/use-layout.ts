import { useLayoutEffect, useState } from "react";
import type { SpecFrameHandle } from "../../../../shared/ui-spec/render";
import type { SpecEditor } from "../use-spec-editor.ts";
import { type Layout, readLayout } from "./geometry.ts";

/**
 * 선택한 요소의 자리. 다시 그리거나, 크기가 바뀌거나, 글꼴이 늦게 오면 다시 잰다.
 */
export function useLayout(
  editor: SpecEditor,
  handle: SpecFrameHandle | null,
  stage: Element | null,
): Layout | null {
  const [layout, setLayout] = useState<Layout | null>(null);

  useLayoutEffect(() => {
    if (!(handle && stage)) return;
    let last = "";
    const measure = () => {
      const next = readLayout(editor, handle, stage);
      const text = JSON.stringify(next);
      if (text === last) return;
      last = text;
      setLayout(next);
    };
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(stage);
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
  }, [editor, handle, stage]);

  return layout?.path === editor.selected ? layout : null;
}
