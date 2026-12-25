import type { PointerEvent } from "react";
import { GRIPS, type Grip } from "../../model/resize.ts";
import { frameStyle } from "./frame-box.tsx";
import type { Frame } from "./space.ts";

const CURSORS = ["ns", "nesw", "ew", "nwse"] as const;

/** 손잡이가 화면에서 향한 쪽의 커서. 돌린 요소는 함께 돌아간다. */
function cursorOf({ x, y }: Grip, angle: number): string {
  const facing = (Math.atan2(x, -y) * 180) / Math.PI + angle;
  const step = ((Math.round(facing / 45) % 4) + 4) % 4;
  return `${CURSORS[step]}-resize`;
}

const PLACE = { "-1": "0%", "0": "50%", "1": "100%" } as const;
const placeOf = (side: -1 | 0 | 1) => PLACE[`${side}`];

/** 변은 보이지 않게 길게, 모서리는 네모로 잡는다. */
const isCorner = ({ x, y }: Grip) => x !== 0 && y !== 0;

function gripSize({ x, y }: Grip) {
  return {
    width: x === 0 ? "100%" : 10,
    height: y === 0 ? "100%" : 10,
  };
}

/** 고른 요소의 여덟 방향 손잡이와, 모서리 바깥의 돌리기 */
export function ResizeHandles({
  frame,
  onResize,
  onRotate,
}: {
  frame: Frame;
  onResize: (grip: Grip, event: PointerEvent) => void;
  onRotate?: (event: PointerEvent) => void;
}) {
  // 높이나 너비가 0에 가까우면 그쪽 손잡이가 서로 겹쳐 잡을 수 없다.
  const usable = GRIPS.filter(
    ({ x, y }) =>
      (frame.width >= 8 || x === 0 || y === 0) &&
      (frame.height >= 8 || y === 0 || x === 0),
  );
  const ordered = [...usable].sort(
    (a, b) => Number(isCorner(a)) - Number(isCorner(b)),
  );
  return (
    <div className="absolute" style={frameStyle(frame)}>
      {onRotate &&
        GRIPS.filter(isCorner).map(({ x, y }) => (
          <div
            key={`rotate:${x}:${y}`}
            data-rotate
            className="pointer-events-auto absolute size-4.5 cursor-grab"
            style={{
              left: placeOf(x),
              top: placeOf(y),
              transform: `translate(${x < 0 ? "-100%" : "0"}, ${y < 0 ? "-100%" : "0"})`,
            }}
            onPointerDown={onRotate}
          />
        ))}
      {ordered.map((grip) => (
        <div
          key={`${grip.x}:${grip.y}`}
          data-grip={`${grip.x},${grip.y}`}
          className="pointer-events-auto absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center"
          style={{
            left: placeOf(grip.x),
            top: placeOf(grip.y),
            cursor: cursorOf(grip, frame.angle),
            ...gripSize(grip),
          }}
          onPointerDown={(event) => onResize(grip, event)}
        >
          {isCorner(grip) && (
            <div className="size-2 shrink-0 rounded-[2px] border border-design bg-background" />
          )}
        </div>
      ))}
    </div>
  );
}

/** 선의 두 끝 */
export function LineHandles({
  frame,
  flip,
  onGrab,
}: {
  frame: Frame;
  flip: boolean;
  onGrab: (end: "start" | "end", event: PointerEvent) => void;
}) {
  const ends = [
    { end: "start" as const, left: "0%", top: flip ? "100%" : "0%" },
    { end: "end" as const, left: "100%", top: flip ? "0%" : "100%" },
  ];
  return (
    <div className="absolute" style={frameStyle(frame)}>
      {ends.map(({ end, left, top }) => (
        <div
          key={end}
          data-line-end={end}
          className="pointer-events-auto absolute size-2.5 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-full border border-design bg-background"
          style={{ left, top }}
          onPointerDown={(event) => onGrab(end, event)}
        />
      ))}
    </div>
  );
}
