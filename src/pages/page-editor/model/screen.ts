import type { Viewport } from "../../../shared/ui-spec";

export const viewportKey = ({ width, height }: Viewport) =>
  `${width}x${height}`;

export const viewportLabel = ({ width, height }: Viewport) =>
  `${width} × ${height}`;

/** 화면 둘레에 두는 여백. 캔버스의 안쪽 여백과 같고 크기 표시가 들어간다. */
const MARGIN = 48;

/** 화면이 작업 영역에 다 보이는 비율. 실제 크기보다 키우지 않는다. */
export function fitScale(
  viewport: Viewport,
  area: { width: number; height: number },
): number {
  return Math.min(
    1,
    Math.max(0, area.width - MARGIN * 2) / viewport.width,
    Math.max(0, area.height - MARGIN * 2) / viewport.height,
  );
}
