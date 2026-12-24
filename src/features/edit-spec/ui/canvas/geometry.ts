import type { ElementPath } from "../../../../shared/ui-spec";
import type { SpecFrameHandle } from "../../../../shared/ui-spec/render";
import type { Rect } from "../../model/measure.ts";
import { childPaths, parentPath } from "../../model/target.ts";
import type { SpecEditor } from "../use-spec-editor.ts";

export type Direction = "vertical" | "horizontal";

/** `origin`에서 센 그 요소의 자리 */
export function rectOf(element: Element, origin: DOMRect): Rect {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left: left - origin.left, top: top - origin.top, width, height };
}

export function directionOf(editor: SpecEditor, path: ElementPath): Direction {
  const element = editor.expansion.spec.elements[path];
  return element?.type === "Container" ? element.props.direction : "vertical";
}

/** 선택 표시를 그리는 데 필요한 자리. `origin`은 오버레이의 왼쪽 위다. */
export interface Layout {
  path: ElementPath;
  rect: Rect;
  frame: Rect;
  parent?: Rect;
  previous?: Rect;
  next?: Rect;
  direction: Direction;
}

export function readLayout(
  editor: SpecEditor,
  handle: SpecFrameHandle,
  stage: Element,
): Layout | null {
  const path = editor.selected;
  const element = path ? handle.find(path) : null;
  if (!(path && element)) return null;
  const origin = stage.getBoundingClientRect();
  const rect = (at: ElementPath | undefined) => {
    const found = at === undefined ? null : handle.find(at);
    return found ? rectOf(found, origin) : undefined;
  };
  const parent = parentPath(editor.expansion, path);
  const layout: Layout = {
    path,
    rect: rectOf(element, origin),
    frame: rectOf(handle.host, origin),
    direction: "vertical",
  };
  if (parent === null) return layout;
  const siblings = childPaths(editor.expansion, parent);
  const index = siblings.indexOf(path);
  return {
    ...layout,
    parent: rect(parent),
    previous: rect(siblings[index - 1]),
    next: rect(siblings[index + 1]),
    direction: directionOf(editor, parent),
  };
}
