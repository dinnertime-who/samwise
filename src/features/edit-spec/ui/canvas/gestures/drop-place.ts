import {
  type ElementKey,
  type ElementPath,
  findParent,
  subtreeKeys,
} from "../../../../../shared/ui-spec";
import type { Box, Point } from "../../../model/box.ts";
import type { Drop } from "../../../model/drop.ts";
import { acceptsChildren, isFree } from "../../../model/operations.ts";
import { chainOf } from "../../../model/selection.ts";
import type { SpecEditor } from "../../use-spec-editor.ts";
import type { Frame, Space } from "../space.ts";

/** 안에 든 프레임의 앞뒤로 보는 가장자리의 폭 */
const EDGE = 6;
const LINE = 2;

export type DropPlace = Drop & {
  free: boolean;
  /** 쌓는 곳에서 들어갈 자리의 선. 자유 배치면 null */
  line: Frame | null;
};

const stackOf = (editor: SpecEditor, path: ElementPath) => {
  const element = editor.expansion.spec.elements[path];
  const stacked =
    element?.type === "Container" && element.props.direction !== "none";
  return stacked ? element.props.direction : null;
};

/** 포인터 아래에서 자식을 받는 가장 안쪽 요소. `moving`의 안쪽은 뺀다. */
function containerAt(
  editor: SpecEditor,
  { handle }: Space,
  { client, moving }: { client: Point; moving: ReadonlySet<ElementKey> },
): ElementKey | null {
  const { spec } = editor.document;
  const accepts = acceptsChildren(editor);
  const blocked = new Set(
    [...moving].flatMap((key) => [...subtreeKeys(spec, key)]),
  );
  for (const hit of handle.pathsAt(client.x, client.y)) {
    const chain = chainOf(editor.expansion, hit);
    if (chain.some((path) => blocked.has(path))) continue;
    const found = chain.reverse().find((path) => {
      const element = spec.elements[path];
      return element !== undefined && accepts(element);
    });
    if (found) return found;
  }
  const root = spec.elements[spec.root];
  return root && accepts(root) ? spec.root : null;
}

/** 쌓는 부모 안에 든 프레임의 가장자리면 그 프레임의 앞뒤에 놓으려는 것이다. */
function outerAtEdge(
  editor: SpecEditor,
  space: Space,
  { key, client }: { key: ElementKey; client: Point },
): ElementKey {
  const parent = findParent(editor.document.spec, key)?.parent;
  const direction = parent && stackOf(editor, parent);
  const point = space.pointIn(key, client);
  const box = space.boxOf(key);
  if (!(parent && direction && point && box)) return key;
  const [at, size] =
    direction === "vertical" ? [point.y, box.height] : [point.x, box.width];
  const edge = Math.min(EDGE / space.zoom, size / 4);
  return at < edge || at > size - edge ? parent : key;
}

function lineBox(
  direction: "vertical" | "horizontal",
  { at, size, zoom }: { at: number; size: Box; zoom: number },
): Box {
  const thickness = LINE / zoom;
  return direction === "vertical"
    ? { x: 0, y: at - thickness / 2, width: size.width, height: thickness }
    : { x: at - thickness / 2, y: 0, width: thickness, height: size.height };
}

/** 쌓는 곳에서 포인터 앞에 가운데가 있는 자식의 수와 그 자리의 선 */
function placeInStack(
  editor: SpecEditor,
  space: Space,
  {
    parent,
    client,
    moving,
  }: { parent: ElementKey; client: Point; moving: ReadonlySet<ElementKey> },
): DropPlace | null {
  const direction = stackOf(editor, parent);
  const point = space.pointIn(parent, client);
  const size = space.boxOf(parent);
  if (!(direction && direction !== "none" && point && size)) return null;
  const vertical = direction === "vertical";
  const pointer = vertical ? point.y : point.x;
  const children: ElementKey[] =
    editor.document.spec.elements[parent]?.children ?? [];
  const rest = children.filter((key) => !moving.has(key));
  const spans = rest.flatMap((key, index) => {
    const box = space.boxOf(key);
    const absolute = editor.expansion.spec.elements[key]?.props.absolute;
    if (!box || absolute) return [];
    return vertical
      ? [{ index, start: box.y, end: box.y + box.height }]
      : [{ index, start: box.x, end: box.x + box.width }];
  });
  const next = spans.find(({ start, end }) => pointer < (start + end) / 2);
  const previous = spans[(next ? spans.indexOf(next) : spans.length) - 1];
  let at = 0;
  if (previous && next) at = (previous.end + next.start) / 2;
  else if (next) at = next.start;
  else if (previous) at = previous.end;
  return {
    parent,
    index: next?.index ?? rest.length,
    free: false,
    line: space.frameIn(
      parent,
      lineBox(direction, { at, size, zoom: space.zoom }),
    ),
  };
}

/** 포인터가 있는 곳에 놓을 때의 부모와 차례. 자식을 받는 곳이 없으면 null */
export function dropPlace(
  editor: SpecEditor,
  space: Space,
  {
    client,
    moving = new Set(),
  }: { client: Point; moving?: ReadonlySet<ElementKey> },
): DropPlace | null {
  const inner = containerAt(editor, space, { client, moving });
  if (inner === null) return null;
  const parent = outerAtEdge(editor, space, { key: inner, client });
  if (!isFree(editor, parent)) {
    return placeInStack(editor, space, { parent, client, moving });
  }
  const children: ElementKey[] =
    editor.document.spec.elements[parent]?.children ?? [];
  const index = children.filter((key) => !moving.has(key)).length;
  return { parent, index, free: true, line: null };
}
