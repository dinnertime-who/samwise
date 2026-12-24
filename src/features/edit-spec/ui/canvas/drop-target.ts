import { type ElementKey, findParent } from "../../../../shared/ui-spec";
import type { SpecFrameHandle } from "../../../../shared/ui-spec/render";
import { type Drop, type DropZone, dropAt } from "../../model/drop.ts";
import type { Rect } from "../../model/measure.ts";
import { acceptsChildren } from "../../model/operations.ts";
import { childPaths } from "../../model/target.ts";
import type { SpecEditor } from "../use-spec-editor.ts";
import { type Direction, directionOf, rectOf } from "./geometry.ts";

/** 가장자리로 보는 폭 */
const EDGE = 8;
const LINE = 2;

export interface CanvasDrop {
  destination: Drop;
  /** 놓일 자리를 보여주는 선 */
  line: Rect;
}

interface Point {
  clientX: number;
  clientY: number;
}

interface Pointing {
  editor: SpecEditor;
  handle: SpecFrameHandle;
  origin: DOMRect;
  moving: ElementKey;
  point: Point;
}

const span = (rect: Rect, direction: Direction) =>
  direction === "vertical"
    ? { start: rect.top, size: rect.height }
    : { start: rect.left, size: rect.width };

/** `direction`으로 쌓는 곳의 `at` 자리를 가로지르는 선 */
function lineAt(box: Rect, direction: Direction, at: number): Rect {
  return direction === "vertical"
    ? { left: box.left, top: at - LINE / 2, width: box.width, height: LINE }
    : { left: at - LINE / 2, top: box.top, width: LINE, height: box.height };
}

/** 안쪽에 놓을 때: 포인터보다 앞에 가운데가 있는 자식의 수와 선의 자리 */
function inside(pointing: Pointing, over: ElementKey, box: Rect) {
  const { editor, handle, origin, moving, point } = pointing;
  const direction = directionOf(editor, over);
  const pointer =
    direction === "vertical"
      ? point.clientY - origin.top
      : point.clientX - origin.left;
  const rects = childPaths(editor.expansion, over)
    .filter((path) => path !== moving)
    .flatMap((path) => {
      const element = handle.find(path);
      return element ? [span(rectOf(element, origin), direction)] : [];
    });
  const index = rects.filter((r) => r.start + r.size / 2 < pointer).length;
  const before = rects[index];
  const last = rects[rects.length - 1];
  let at = span(box, direction).start + LINE;
  if (before) at = before.start - LINE;
  else if (last) at = last.start + last.size + LINE;
  return { insideIndex: index, line: lineAt(box, direction, at) };
}

/** 포인터 아래의 요소. 놓은 컴포넌트의 안쪽이면 그 놓은 자리다. */
function keyUnder({ editor, handle, point }: Pointing): ElementKey | null {
  const hit = handle.pathAt(point.clientX, point.clientY);
  if (!hit) return null;
  return editor.expansion.origins[hit]?.placements[0]?.path ?? hit;
}

export function canvasDrop(pointing: Pointing): CanvasDrop | null {
  const { editor, handle, origin, moving, point } = pointing;
  const { spec } = editor.document;
  const over = keyUnder(pointing);
  const element = over === null ? undefined : spec.elements[over];
  const found = over === null ? null : handle.find(over);
  if (!(over !== null && element && found)) return null;
  const box = rectOf(found, origin);
  const accepts = acceptsChildren(editor);
  const parent = findParent(spec, over);
  const direction = parent ? directionOf(editor, parent.parent) : "vertical";
  const { start, size } = span(box, direction);
  const pointer =
    direction === "vertical"
      ? point.clientY - origin.top
      : point.clientX - origin.left;
  const edge = Math.min(EDGE, size / 4);
  let zone: DropZone = pointer < start + size / 2 ? "before" : "after";
  const atEdge = pointer < start + edge || pointer > start + size - edge;
  if (!parent || (accepts(element) && !atEdge)) zone = "inside";
  const within = zone === "inside" ? inside(pointing, over, box) : null;
  const destination = dropAt(spec, accepts, {
    moving,
    over,
    zone,
    insideIndex: within?.insideIndex,
  });
  if (!destination) return null;
  const at = zone === "before" ? start : start + size;
  return { destination, line: within?.line ?? lineAt(box, direction, at) };
}
