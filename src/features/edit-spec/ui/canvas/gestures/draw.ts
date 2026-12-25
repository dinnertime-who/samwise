import { type Box, boundsOf, type Point } from "../../../model/box.ts";
import type { Drawable } from "../../../model/draw.ts";
import { drawElement, insertDrawn, wrapRoot } from "../../../model/draw.ts";
import { fixed, patchElement } from "../../../model/patch.ts";
import { drawnBox, lineBetween, straighten } from "../../../model/resize.ts";
import { snapPoint } from "../../../model/snap.ts";
import { SELECT } from "../../../model/tool.ts";
import { findComponentPlaces } from "../../../model/usage.ts";
import { followPointer } from "../../follow-pointer.ts";
import type { SpecEditor } from "../../use-spec-editor.ts";
import type { Space } from "../space.ts";
import { clientOf, type Down, type GestureContext } from "./context.ts";
import { type DropPlace, dropPlace } from "./drop-place.ts";
import { guideFrames, REACH, snapBoxes } from "./guides.ts";

type Shape = { box: Box; flip: boolean };

/** 자식을 받지 않는 맨 바깥에 그릴 때 감쌀 수 있는지. 쓰는 곳이 있으면 이유를 알린다. */
function canWrap(editor: SpecEditor): boolean {
  const places = findComponentPlaces(editor);
  if (places.length > 0) editor.block({ action: "wrap", places });
  return places.length === 0;
}

function shapeOf(
  drawable: Drawable,
  { from, to }: { from: Point; to: Point },
  event: { shiftKey: boolean; altKey: boolean },
): Shape {
  if (drawable.type === "Line") {
    const end = event.shiftKey ? straighten(from, to) : to;
    return lineBetween({ start: from, end });
  }
  const keys = {
    keepRatio: event.shiftKey || drawable.type === "Icon",
    fromCenter: event.altKey,
  };
  return { box: drawnBox(from, to, keys), flip: false };
}

function create(
  context: GestureContext,
  drawable: Drawable,
  {
    place,
    space,
    at,
    shape,
  }: {
    place: DropPlace | null;
    space: Space;
    at: Point;
    shape: Shape | null;
  },
): void {
  const editor = context.editor();
  const element = drawElement(drawable, {
    at: shape?.box ?? at,
    size: shape?.box ?? null,
    flip: shape?.flip,
  });
  let { document } = editor;
  let drop = place;
  if (!drop) {
    const own = space.boxOf(document.spec.root);
    if (!own) return;
    const drawn = { x: at.x, y: at.y, width: 100, height: 100 };
    const area = boundsOf([own, shape?.box ?? drawn]);
    document = wrapRoot(document, own);
    drop = { parent: document.spec.root, index: 1, free: true, line: null };
    document = patchElement(document, document.spec.root, {
      width: fixed(Math.ceil(Math.max(own.width, area.x + area.width))),
      height: fixed(Math.ceil(Math.max(own.height, area.y + area.height))),
    });
  }
  if (!drop.free) Object.assign(element.props, { x: 0, y: 0 });
  const added = insertDrawn(document, element, drop);
  editor.commit(added.document, { select: [added.key] });
  if (drawable.type === "Text") context.editText(added.key, true);
}

/** 고른 도구로 그린다. 누르기만 하면 기본 크기로 놓는다. */
export function startDraw(
  context: GestureContext,
  drawable: Drawable,
  down: Down,
): void {
  const editor = context.editor();
  const space = context.space();
  if (!(space && editor.checkAddition())) return;
  const place = dropPlace(editor, space, { client: clientOf(down) });
  if (!place && !canWrap(editor)) return;
  const parent = place?.parent ?? editor.document.spec.root;
  const others = snapBoxes(editor, space, { parent, moving: new Set() });
  const reach = REACH / space.zoom;
  const snapped = (client: Point, exact: boolean) => {
    const point = space.pointIn(parent, client) ?? { x: 0, y: 0 };
    const found = snapPoint(point, exact ? [] : others, {
      reach,
      axes: ["x", "y"],
    });
    const at = {
      x: Math.round(found.point.x),
      y: Math.round(found.point.y),
    };
    return { at, guides: found.guides };
  };
  const from = snapped(clientOf(down), down.metaKey).at;
  let shape: Shape | null = null;
  followPointer(down, {
    move: (event) => {
      const { at, guides } = snapped(clientOf(event), event.metaKey);
      shape = shapeOf(drawable, { from, to: at }, event);
      const ghost = space.frameIn(parent, shape.box);
      context.show({
        ghosts: ghost ? [ghost] : [],
        guides: guideFrames(space, parent, guides),
        line: place?.line,
      });
    },
    end: (moved, cancelled) => {
      context.show(null);
      context.setTool(SELECT);
      if (cancelled) return;
      create(context, drawable, {
        place,
        space,
        at: from,
        shape: moved ? shape : null,
      });
    },
  });
}
