import {
  createId,
  type ElementKey,
  findParent,
} from "../../../../../shared/ui-spec";
import { isPositioned } from "../../../model/arrange.ts";
import { type Box, type Point, rotate } from "../../../model/box.ts";
import { fixed, patchElement } from "../../../model/patch.ts";
import {
  type Grip,
  lineBetween,
  lineEnds,
  resizeBox,
  straighten,
} from "../../../model/resize.ts";
import { type Guide, snapPoint } from "../../../model/snap.ts";
import { followPointer } from "../../follow-pointer.ts";
import type { SpecEditor } from "../../use-spec-editor.ts";
import { clientOf, type Down, type GestureContext } from "./context.ts";
import { guideFrames, REACH, snapBoxes } from "./guides.ts";

/** 쌓는 부모가 가운데에 둔 축에서는 양쪽이 함께 늘어, 손잡이가 움직인 것의 두 배가 된다. */
function growth(editor: SpecEditor, parent: ElementKey | undefined): Point {
  const element = parent ? editor.expansion.spec.elements[parent] : undefined;
  if (element?.type !== "Container") return { x: 1, y: 1 };
  const { direction, align, justify } = element.props;
  if (direction === "none") return { x: 1, y: 1 };
  const [x, y] = direction === "vertical" ? [align, justify] : [justify, align];
  return { x: x === "center" ? 2 : 1, y: y === "center" ? 2 : 1 };
}

const cornerOf = ({ x, y, width, height }: Box, grip: Grip): Point => ({
  x: x + ((grip.x + 1) / 2) * width,
  y: y + ((grip.y + 1) / 2) * height,
});

/** 손잡이를 끌어 크기를 바꾼다. 한 번 끄는 동안의 변경은 되돌리기 한 단계다. */
export function startResize(
  context: GestureContext,
  { key, grip }: { key: ElementKey; grip: Grip },
  down: Down,
): void {
  const start = context.editor();
  const space = context.space();
  const box = space?.boxOf(key);
  if (!(space && box)) return;
  const { document } = start;
  const parent = findParent(document.spec, key)?.parent;
  const positioned = isPositioned(document.spec, key);
  const angle = space.angleOf(key);
  const rotation = positioned
    ? (start.expansion.spec.elements[key]?.props.rotation ?? 0)
    : 0;
  const times = positioned ? { x: 1, y: 1 } : growth(start, parent);
  const others =
    positioned && parent && rotation === 0
      ? snapBoxes(start, space, { parent, moving: new Set([key]) })
      : [];
  const axes = [
    ...(grip.x === 0 ? [] : ["x" as const]),
    ...(grip.y === 0 ? [] : ["y" as const]),
  ];
  const corner = cornerOf(box, grip);
  const coalesceKey = `resize:${createId()}`;
  const from = clientOf(down);
  let panned: Point = { x: 0, y: 0 };
  let changed = false;

  const snapped = (delta: Point): { delta: Point; guides: Guide[] } => {
    const found = snapPoint(
      { x: corner.x + delta.x, y: corner.y + delta.y },
      others,
      { reach: REACH / space.zoom, axes },
    );
    return {
      guides: found.guides,
      delta: { x: found.point.x - corner.x, y: found.point.y - corner.y },
    };
  };

  /** 맨 바깥은 왼쪽 위가 고정이라, 왼쪽이나 위로 늘린 만큼 작업 영역을 옮긴다. */
  const holdOpposite = (next: Box) => {
    const wanted = {
      x: grip.x < 0 ? (box.width - next.width) * space.zoom : 0,
      y: grip.y < 0 ? (box.height - next.height) * space.zoom : 0,
    };
    context.camera.pan({ x: wanted.x - panned.x, y: wanted.y - panned.y });
    panned = wanted;
  };

  followPointer(down, {
    move: (event) => {
      const raw = rotate(
        {
          x: (event.clientX - from.x) / space.zoom,
          y: (event.clientY - from.y) / space.zoom,
        },
        rotation - angle,
      );
      const { delta, guides } =
        event.metaKey || event.shiftKey
          ? { delta: raw, guides: [] }
          : snapped(raw);
      const next = resizeBox(
        box,
        { x: delta.x * times.x, y: delta.y * times.y },
        {
          grip,
          rotation,
          keys: { keepRatio: event.shiftKey, fromCenter: event.altKey },
        },
      );
      const resized = {
        ...(next.width !== Math.round(box.width) && {
          width: fixed(next.width),
        }),
        ...(next.height !== Math.round(box.height) && {
          height: fixed(next.height),
        }),
      };
      changed = true;
      context.editor().commit(
        patchElement(document, key, {
          ...resized,
          ...(positioned && {
            x: Math.round(next.x),
            y: Math.round(next.y),
          }),
        }),
        { coalesceKey },
      );
      if (!parent) holdOpposite(next);
      context.show({ guides: guideFrames(space, parent ?? key, guides) });
    },
    end: (_, cancelled) => {
      context.show(null);
      if (cancelled && changed) {
        context.editor().commit(document, { coalesceKey });
      }
      context.editor().endTyping();
    },
  });
}

/** 선의 한쪽 끝을 끈다. ⇧는 45도 단위로 맞춘다. */
export function startLineEnd(
  context: GestureContext,
  { key, end }: { key: ElementKey; end: "start" | "end" },
  down: Down,
): void {
  const start = context.editor();
  const space = context.space();
  const { document } = start;
  const element = document.spec.elements[key];
  const parent = findParent(document.spec, key)?.parent;
  const box = space?.boxOf(key);
  if (!(space && box && parent && element?.type === "Line")) return;
  const ends = lineEnds(box, element.props.flip);
  const fixedEnd = end === "start" ? ends.end : ends.start;
  const others = snapBoxes(start, space, { parent, moving: new Set([key]) });
  const coalesceKey = `resize:${createId()}`;
  let changed = false;
  followPointer(down, {
    move: (event) => {
      const point = space.pointIn(parent, clientOf(event));
      if (!point) return;
      const found = event.shiftKey
        ? { point: straighten(fixedEnd, point), guides: [] }
        : snapPoint(point, event.metaKey ? [] : others, {
            reach: REACH / space.zoom,
            axes: ["x", "y"],
          });
      const next = lineBetween({ start: fixedEnd, end: found.point });
      changed = true;
      context.editor().commit(
        patchElement(document, key, {
          x: Math.round(next.box.x),
          y: Math.round(next.box.y),
          width: fixed(Math.round(next.box.width)),
          height: fixed(Math.round(next.box.height)),
          flip: next.flip,
        }),
        { coalesceKey },
      );
      context.show({ guides: guideFrames(space, parent, found.guides) });
    },
    end: (_, cancelled) => {
      context.show(null);
      if (cancelled && changed) {
        context.editor().commit(document, { coalesceKey });
      }
      context.editor().endTyping();
    },
  });
}
