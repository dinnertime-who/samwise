import {
  createId,
  type ElementKey,
  type ElementPath,
  findParent,
} from "../../../../../shared/ui-spec";
import { isPositioned } from "../../../model/arrange.ts";
import { type Box, boundsOf, type Point, rotate } from "../../../model/box.ts";
import { copyElements, pasteElements } from "../../../model/clipboard.ts";
import { acceptsChildren, isFree } from "../../../model/operations.ts";
import { patchAll } from "../../../model/patch.ts";
import { movableKeys } from "../../../model/selection.ts";
import { type Guide, snapMove } from "../../../model/snap.ts";
import { transferElements } from "../../../model/transfer.ts";
import { followPointer } from "../../follow-pointer.ts";
import type { SpecEditor } from "../../use-spec-editor.ts";
import type { Frame, Space } from "../space.ts";
import { clientOf, type Down, type GestureContext } from "./context.ts";
import { type DropPlace, dropPlace } from "./drop-place.ts";
import { guideFrames, REACH, snapBoxes } from "./guides.ts";

type Item = {
  key: ElementKey;
  parent: ElementKey;
  box: Box;
  /** 누를 때의 가운데. 포인터와 같은 좌표다. */
  center: Point;
  frame: Frame;
};

function readItems(
  editor: SpecEditor,
  space: Space,
  keys: readonly ElementKey[],
): Item[] {
  return keys.flatMap((key) => {
    const parent = findParent(editor.document.spec, key)?.parent;
    const box = space.boxOf(key);
    const center = space.clientCenter(key);
    const frame = space.frameOf(key);
    return parent && box && center && frame
      ? [{ key, parent, box, center, frame }]
      : [];
  });
}

/** ⌥로 끌면 같은 자리에 사본을 만들고 사본을 옮긴다. 읽은 자리는 원본의 것을 쓴다. */
function duplicated(editor: SpecEditor, items: Item[]) {
  let { document } = editor;
  const copies = items.map((item) => {
    const children = document.spec.elements[item.parent]?.children ?? [];
    const result = pasteElements(document, copyElements(document, [item.key]), {
      destination: { parent: item.parent, index: children.length },
      accepts: acceptsChildren(editor),
      shift: 0,
    });
    if (!result) return item;
    document = result.document;
    return { ...item, key: result.keys[0] };
  });
  return { document, items: copies };
}

const alongAxis = ({ x, y }: Point): Point =>
  Math.abs(x) > Math.abs(y) ? { x, y: 0 } : { x: 0, y };

/**
 * 고른 요소를 끌어 옮긴다. 자유롭게 놓인 요소는 바로 따라오고 형제와 부모에 맞는다. 쌓인
 * 요소는 놓일 자리만 보이고, 놓을 때 차례나 부모가 바뀐다.
 */
export function startMove(
  context: GestureContext,
  {
    down,
    selection,
    picked,
  }: {
    down: Down;
    /** 누르며 고른 것. editor에는 다음에 그릴 때 들어간다. */
    selection: readonly ElementPath[];
    /** 누른 요소. 여럿을 고른 채 끌지 않고 떼면 이것만 남긴다. */
    picked: ElementPath;
  },
): void {
  const start = context.editor();
  const space = context.space();
  const keys = movableKeys(start, selection);
  if (!space || keys.length === 0) return;
  const originals = readItems(start, space, keys);
  if (originals.length !== keys.length) return;
  const { items, document } = down.altKey
    ? duplicated(start, originals)
    : { items: originals, document: start.document };
  const moving = new Set(items.map(({ key }) => key));
  const [first] = items;
  const together = items.every(({ parent }) => parent === first.parent);
  const live = items.every(({ key }) => isPositioned(document.spec, key));
  const others = snapBoxes(start, space, { parent: first.parent, moving });
  const coalesceKey = `move:${createId()}`;
  const from = clientOf(down);
  let place: DropPlace | null = null;
  let delta: Point = { x: 0, y: 0 };
  let changed = false;

  const commit = (next: typeof document, select = false) => {
    changed = true;
    context.editor().commit(next, {
      coalesceKey,
      ...(select && { select: items.map(({ key }) => key) }),
    });
  };

  /** 화면에서 움직인 거리를 부모의 축으로 */
  const inParent = (parent: ElementKey, { x, y }: Point) =>
    rotate({ x: x / space.zoom, y: y / space.zoom }, -space.angleOf(parent));

  const snap = (exact: boolean): Guide[] => {
    if (exact || !together) return [];
    const local = inParent(first.parent, delta);
    const bounds = boundsOf(items.map(({ box }) => box));
    const found = snapMove(
      { ...bounds, x: bounds.x + local.x, y: bounds.y + local.y },
      others,
      REACH / space.zoom,
    );
    const back = rotate(found.offset, space.angleOf(first.parent));
    delta = {
      x: delta.x + back.x * space.zoom,
      y: delta.y + back.y * space.zoom,
    };
    return found.guides;
  };

  const placed = () =>
    patchAll(
      document,
      items.map(({ key, parent, box }) => {
        const by = inParent(parent, delta);
        return [
          key,
          { x: Math.round(box.x + by.x), y: Math.round(box.y + by.y) },
        ];
      }),
    );

  /** 놓을 부모 안에서의 자리 */
  const boxesIn = (parent: ElementKey) =>
    new Map(
      items.map(({ key, box, center }) => {
        const at = space.pointIn(parent, {
          x: center.x + delta.x,
          y: center.y + delta.y,
        }) ?? { x: 0, y: 0 };
        return [
          key,
          { ...box, x: at.x - box.width / 2, y: at.y - box.height / 2 },
        ] as const;
      }),
    );

  const stays = () =>
    place === null ||
    (live && items.every(({ parent }) => parent === place?.parent));

  followPointer(down, {
    move: (event) => {
      const client = clientOf(event);
      delta = { x: client.x - from.x, y: client.y - from.y };
      if (event.shiftKey) delta = alongAxis(delta);
      place = dropPlace(context.editor(), space, { client, moving });
      const guides = live && stays() ? snap(event.metaKey) : [];
      if (live) commit(placed(), !changed);
      context.show({
        ghosts: live
          ? []
          : items.map(({ frame }) => ({
              ...frame,
              center: {
                x: frame.center.x + delta.x,
                y: frame.center.y + delta.y,
              },
            })),
        target: place && !stays() ? space.frameOf(place.parent) : null,
        line: stays() ? null : place?.line,
        guides: guideFrames(space, first.parent, guides),
      });
    },
    end: (moved, cancelled) => {
      context.show(null);
      if (cancelled && changed) commit(start.document);
      if (moved && place && !stays()) {
        const now = context.editor();
        const next = transferElements(document, boxesIn(place.parent), {
          destination: place,
          accepts: acceptsChildren(now),
          isFree: (key) => isFree(now, key),
          shownSize: (key) => now.expansion.spec.elements[key]?.props ?? null,
        });
        if (next) commit(next, true);
      }
      context.editor().endTyping();
      if (!moved && !cancelled && !down.shiftKey && selection.length > 1) {
        context.editor().select(picked);
      }
    },
  });
}
