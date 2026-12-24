import { Panel, useReactFlow, useViewportStore } from "@xyflow/react";
import { IconButton } from "../../../shared/ui";

export const MIN_ZOOM = 0.02;
export const MAX_ZOOM = 2;

/** '전체 보기'. 위에는 이름표, 아래에는 비율 조절이 들어갈 자리를 남긴다. */
export const FIT_VIEW = {
  padding: {
    top: "56px",
    right: "48px",
    bottom: "72px",
    left: "48px",
  },
  minZoom: MIN_ZOOM,
  maxZoom: 1,
} as const;

export function ZoomBar() {
  const zoom = useViewportStore((state) => state.transform[2]);
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  return (
    <Panel
      position="bottom-left"
      className="flex h-9 items-center gap-1 rounded-box border border-line bg-panel px-1.5"
    >
      <IconButton
        icon="minus"
        label="축소"
        disabledReason={zoom <= MIN_ZOOM ? "가장 작은 비율입니다" : undefined}
        onClick={() => zoomOut()}
      />
      <output aria-label="비율" className="min-w-11 text-center">
        {Math.round(zoom * 100)}%
      </output>
      <IconButton
        icon="plus"
        label="확대"
        disabledReason={zoom >= MAX_ZOOM ? "가장 큰 비율입니다" : undefined}
        onClick={() => zoomIn()}
      />
      <span aria-hidden="true" className="mx-1 h-full w-px bg-line" />
      <button
        type="button"
        className="h-7 rounded-control px-2.5 hover:bg-chrome"
        onClick={() => fitView(FIT_VIEW)}
      >
        전체 보기
      </button>
    </Panel>
  );
}
