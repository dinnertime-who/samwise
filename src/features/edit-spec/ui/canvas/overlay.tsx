import type { PointerEvent } from "react";
import {
  type MeasureLine,
  measureLines,
  type Rect,
} from "../../model/measure.ts";
import type { Layout } from "./geometry.ts";

/** 선택 테두리가 요소에서 바깥으로 나가는 폭 */
const RING = 3;
/** 크기 표시를 그린 화면 아래에서 띄우는 간격 */
const BADGE_GAP = 20;
const TICK = 9;

export type Side = "left" | "right";

const shown = (value: number) => Math.round(value * 10) / 10;

/** 선의 자리는 화면의 px, 숫자는 설계의 px다. */
function Line({ axis, x, y, length, value }: MeasureLine & { value: number }) {
  const vertical = axis === "y";
  const along = vertical
    ? { left: x, top: y, width: 1, height: length }
    : { left: x, top: y, width: length, height: 1 };
  const tick = (offset: number) =>
    vertical
      ? { left: x - (TICK - 1) / 2, top: y + offset, width: TICK, height: 1 }
      : { left: x + offset, top: y - (TICK - 1) / 2, width: 1, height: TICK };
  const label = vertical
    ? { left: x + 8, top: y + length / 2, transform: "translateY(-50%)" }
    : { left: x + length / 2, top: y + 8, transform: "translateX(-50%)" };
  return (
    <>
      <div className="absolute bg-design" style={along} />
      <div className="absolute bg-design" style={tick(0)} />
      <div className="absolute bg-design" style={tick(length - 1)} />
      <span
        className="absolute rounded-sm bg-background px-0.5 font-semibold text-design text-2xs"
        style={label}
      >
        {shown(value)}
      </span>
    </>
  );
}

function Handle({
  side,
  rect,
  onGrab,
}: {
  side: Side;
  rect: Rect;
  onGrab: (side: Side, event: PointerEvent) => void;
}) {
  const x = side === "left" ? rect.left - 2 : rect.left + rect.width + 2;
  // 잡는 곳은 변 전체다. 화면보다 긴 요소는 가운데 표시가 안 보일 수 있다.
  return (
    <div
      data-handle={side}
      className="pointer-events-auto absolute flex w-2 -translate-x-1/2 cursor-ew-resize items-center justify-center"
      style={{ left: x, top: rect.top, height: rect.height }}
      onPointerDown={(event) => onGrab(side, event)}
    >
      <div className="h-4 w-2 shrink-0 rounded-sm border-2 border-design bg-background" />
    </div>
  );
}

const divide = (rect: Rect | undefined, by: number): Rect | undefined =>
  rect && {
    left: rect.left / by,
    top: rect.top / by,
    width: rect.width / by,
    height: rect.height / by,
  };

/** 선택한 요소의 테두리, 바깥까지의 간격, 크기, 너비 손잡이 */
export function Overlay({
  layout,
  scale,
  onGrab,
}: {
  layout: Layout;
  /** 화면에 보이는 비율. `layout`은 화면의 px다. */
  scale: number;
  /** 주면 좌우 손잡이를 둔다. */
  onGrab?: (side: Side, event: PointerEvent) => void;
}) {
  const { rect, frame, parent, previous, next, direction } = layout;
  const design = divide(rect, scale) as Rect;
  const outer = divide(parent, scale);
  const lines = outer
    ? measureLines(design, {
        parent: outer,
        previous: divide(previous, scale),
        next: divide(next, scale),
        direction,
      })
    : [];
  const bottom = Math.max(frame.top + frame.height, rect.top + rect.height);
  return (
    <>
      <div
        data-selection
        className="absolute rounded-sm border-2 border-design shadow-[inset_0_0_0_1px_var(--background)]"
        style={{
          left: rect.left - RING,
          top: rect.top - RING,
          width: rect.width + RING * 2,
          height: rect.height + RING * 2,
        }}
      />
      {lines.map((line) => (
        <Line
          key={`${line.axis}:${line.x}:${line.y}`}
          axis={line.axis}
          x={line.x * scale}
          y={line.y * scale}
          length={line.length * scale}
          value={line.length}
        />
      ))}
      <span
        data-size
        className="absolute -translate-x-1/2 whitespace-nowrap rounded-sm bg-design px-2 py-0.5 text-xs text-primary-foreground"
        style={{ left: rect.left + rect.width / 2, top: bottom + BADGE_GAP }}
      >
        {shown(design.width)} × {shown(design.height)}
      </span>
      {onGrab && (
        <>
          <Handle side="left" rect={rect} onGrab={onGrab} />
          <Handle side="right" rect={rect} onGrab={onGrab} />
        </>
      )}
    </>
  );
}
