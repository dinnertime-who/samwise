import { createId, type ElementKey } from "../../../../../shared/ui-spec";
import type { Point } from "../../../model/box.ts";
import { patchElement } from "../../../model/patch.ts";
import { followPointer } from "../../follow-pointer.ts";
import { clientOf, type Down, type GestureContext } from "./context.ts";

const SNAP = 15;

const angleFrom = (center: Point, point: Point) =>
  (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI;

/** -180 초과 180 이하로 맞춘다. */
const normalized = (degrees: number) => {
  const turned = ((degrees % 360) + 360) % 360;
  return turned > 180 ? turned - 360 : turned;
};

/** 모서리 바깥을 끌어 돌린다. ⇧는 15도 단위다. */
export function startRotate(
  context: GestureContext,
  key: ElementKey,
  down: Down,
): void {
  const start = context.editor();
  const { document } = start;
  const element = document.spec.elements[key];
  const center = context.space()?.clientCenter(key);
  if (!center || !element || element.type === "Component") return;
  const before = element.props.rotation;
  const from = angleFrom(center, clientOf(down));
  const coalesceKey = `rotate:${createId()}`;
  let changed = false;
  followPointer(down, {
    move: (event) => {
      const turned = before + angleFrom(center, clientOf(event)) - from;
      const step = event.shiftKey ? SNAP : 1;
      const rotation = normalized(Math.round(turned / step) * step);
      changed = true;
      context
        .editor()
        .commit(patchElement(document, key, { rotation }), { coalesceKey });
    },
    end: (_, cancelled) => {
      if (cancelled && changed) {
        context.editor().commit(document, { coalesceKey });
      }
      context.editor().endTyping();
    },
  });
}
