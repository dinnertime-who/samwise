/* 결과 이미지 위의 자리. 좌표는 문서 왼쪽 위에서 잰 CSS px이다. */
import type { Box } from "../../../shared/inspection";

/** 테두리를 요소에서 띄우는 거리. 흰 2px 위에 3px 테두리를 두른다. */
const RING = 5;

export function ringBox({ x, y, width, height }: Box): Box {
  return {
    x: x - RING,
    y: y - RING,
    width: width + RING * 2,
    height: height + RING * 2,
  };
}

/** 요소가 창보다 클 때 앞에 남기는 여백 */
const LEAD = 16;

function along(start: number, length: number, view: number): number {
  if (length > view) return Math.max(0, start - LEAD);
  return Math.max(0, start + length / 2 - view / 2);
}

/** 상자를 창 가운데에 두는 스크롤 자리. 상자가 창보다 크면 시작을 맞춘다. */
export function centerOn(box: Box, view: { width: number; height: number }) {
  return {
    left: along(box.x, box.width, view.width),
    top: along(box.y, box.height, view.height),
  };
}

/**
 * 함께 굴러가는 창이 갈 자리. `target`(시작에서 같은 거리)을 향하되, 이번에 옮긴 만큼(`moved`)을
 * 넘지 않고 반대로 가지 않는다. 길이가 달라 한쪽이 끝에 걸린 뒤에도 긴 쪽이 튀지 않는다.
 */
export function follow(now: number, moved: number, target: number): number {
  const wanted = target - now;
  const low = Math.min(0, moved);
  const high = Math.max(0, moved);
  return now + Math.min(high, Math.max(low, wanted));
}
