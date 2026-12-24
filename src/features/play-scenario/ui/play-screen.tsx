import { useLayoutEffect, useRef, useState } from "react";
import { fitScale, scaled } from "../../../shared/lib/scale.ts";
import { useElementSize } from "../../../shared/lib/use-element-size.ts";
import type {
  ElementPath,
  Expansion,
  Unresolved,
  Viewport,
} from "../../../shared/ui-spec";
import {
  SpecFrame,
  type SpecFrameHandle,
} from "../../../shared/ui-spec/render";
import { moveFocus } from "./move-focus.ts";
import { type Box, useTargetBox } from "./use-target-box.ts";

/** 화면 둘레에 두는 여백 */
const MARGIN = 24;
/** 화면 가장자리의 표시와 초점 테두리가 잘리지 않게 두는 폭 */
const BLEED = 8;
/** 표시를 요소 바깥에 두는 폭. 파란 테두리 2px과 그 안쪽의 흰 선 1px이다. */
const MARK = 3;

/** 다음에 누를 곳. 수동이면 누를 수 있는 버튼이고, 자동이면 표시만 한다. */
function Target({
  box,
  label,
  step,
  onPress,
  onScroll,
}: {
  box: Box;
  label: string;
  step: number;
  /** 없으면 누를 수 없다 */
  onPress?: () => void;
  onScroll: (x: number, y: number) => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const pressable = Boolean(onPress);
  // 누를 곳이 새로 생기면 초점을 받는다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 걸음마다 버튼이 새로 생긴다
  useLayoutEffect(() => {
    moveFocus(button.current);
  }, [step, pressable]);
  const style = {
    left: box.left + BLEED - MARK,
    top: box.top + BLEED - MARK,
    width: box.width + MARK * 2,
    height: box.height + MARK * 2,
  };
  // 흰 선은 안팎에 둔다. 파란 버튼 위에서도 테두리가 보인다.
  const mark =
    "absolute border-2 border-design ring-1 ring-background inset-ring-1 inset-ring-background";
  if (!onPress) {
    return <div aria-hidden="true" data-next className={mark} style={style} />;
  }
  return (
    <button
      key={step}
      ref={button}
      type="button"
      data-next
      aria-label={label}
      className={`pointer-events-auto cursor-pointer ${mark}`}
      style={style}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPress}
      onWheel={(event) => onScroll(event.deltaX, event.deltaY)}
    />
  );
}

/**
 * 시나리오의 화면 크기로 그린 페이지 하나. 작업 영역보다 크면 줄이고, 긴 페이지는 그 안에서
 * 굴린다.
 */
export function PlayScreen({
  pageKey,
  expansion,
  values,
  viewport,
  target,
  label,
  step,
  unresolvedLabel,
  onPress,
}: {
  /** 바뀌면 새 페이지다 */
  pageKey: string;
  expansion: Expansion;
  values: Record<ElementPath, string>;
  viewport: Viewport;
  target: ElementPath | null;
  label: string;
  /** 지금까지 한 행동의 수 */
  step: number;
  unresolvedLabel: (unresolved: Unresolved) => string;
  onPress?: () => void;
}) {
  const [area, setArea] = useState<HTMLDivElement | null>(null);
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [handle, setHandle] = useState<SpecFrameHandle | null>(null);
  const scale = fitScale(viewport, useElementSize(area), MARGIN);
  const style = scaled(scale, viewport);
  const box = useTargetBox({
    handle,
    scroller,
    stage,
    path: target,
    step,
    scale,
  });
  // 처음 보는 페이지는 바로 보여주고, 바뀔 때만 서서히 나온다.
  const [shown, setShown] = useState({ pageKey, turned: false });
  if (shown.pageKey !== pageKey) setShown({ pageKey, turned: true });

  return (
    <div ref={setArea} className="flex min-h-0 flex-1 overflow-hidden">
      {scale > 0 && (
        <div
          ref={setStage}
          className="relative m-auto shrink-0"
          style={style.box ?? viewport}
        >
          {/* 페이지마다 새로 만들어 굴린 자리가 남지 않게 한다. */}
          <div
            key={pageKey}
            ref={setScroller}
            data-screen
            className={`overflow-auto bg-background ${shown.turned ? "animate-page-in" : ""}`}
            style={{ ...viewport, ...style.content }}
          >
            {/* biome-ignore lint/a11y/noStaticElementInteractions: 누른 곳 때문에 초점이 빠지지 않게 한다 */}
            <div
              className="select-none"
              onMouseDown={(event) => event.preventDefault()}
            >
              <SpecFrame
                ref={setHandle}
                expansion={expansion}
                width={viewport.width}
                minHeight={viewport.height}
                interactive={false}
                values={values}
                unresolvedLabel={unresolvedLabel}
              />
            </div>
          </div>
          <div
            className="pointer-events-none absolute overflow-clip"
            style={{ inset: -BLEED }}
          >
            {box && (
              <Target
                box={box}
                label={label}
                step={step}
                onPress={onPress}
                onScroll={(x, y) => scroller?.scrollBy(x / scale, y / scale)}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
