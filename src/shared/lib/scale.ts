/** 정한 크기의 화면을 작업 영역에 줄여 넣는 계산 */
import type { CSSProperties } from "react";

export interface Size {
  width: number;
  height: number;
}

/** `size`가 둘레에 `margin`을 두고 `area`에 다 보이는 비율. 실제 크기보다 키우지 않는다. */
export function fitScale(size: Size, area: Size, margin: number): number {
  return Math.min(
    1,
    Math.max(0, area.width - margin * 2) / size.width,
    Math.max(0, area.height - margin * 2) / size.height,
  );
}

/**
 * 배율은 자리를 바꾸지 않으므로 바깥 상자(`box`)에 줄인 크기를 주고, 배율은 그 안의
 * 내용(`content`)에 준다.
 */
export function scaled(
  scale: number,
  size: Size,
): { box?: CSSProperties; content?: CSSProperties } {
  if (scale === 1) return {};
  return {
    box: { width: size.width * scale, height: size.height * scale },
    content: { transform: `scale(${scale})`, transformOrigin: "top left" },
  };
}
