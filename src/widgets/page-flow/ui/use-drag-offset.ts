import type { NodeChangeset } from "@xyflow/react";
import { useRef } from "react";
import type { Position } from "../../../shared/ui-spec";
import type { PageFlowRFNode } from "./page-node";

const NONE: Position = { x: 0, y: 0 };

/**
 * React Flow는 `nodeDragThreshold`를 넘은 자리부터 옮긴 거리를 센다. 누른 자리에서 거기까지를
 * 더해 끌어 놓은 페이지가 포인터만큼 가게 한다.
 */
export function useDragOffset() {
  const pressed = useRef(NONE);
  const offset = useRef(NONE);

  const shift = ({ x, y }: Position): Position => ({
    x: x + offset.current.x,
    y: y + offset.current.y,
  });

  return {
    press: ({ clientX, clientY }: { clientX: number; clientY: number }) => {
      pressed.current = { x: clientX, y: clientY };
      offset.current = NONE;
    },
    start: (event: MouseEvent | TouchEvent, zoom: number) => {
      // 손가락으로 끄는 화면은 대상이 아니다.
      if (!("clientX" in event)) return;
      const { clientX, clientY } = event;
      offset.current = {
        x: (clientX - pressed.current.x) / zoom,
        y: (clientY - pressed.current.y) / zoom,
      };
    },
    shift,
    /** 위치의 변경을 그 자리에서 고친다. */
    shiftChanges: (changes: NodeChangeset<PageFlowRFNode>) => {
      for (const change of changes.getByType("position")) {
        if (change.position) change.position = shift(change.position);
      }
      return changes;
    },
  };
}
