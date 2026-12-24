import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import type { Box, ScreenImage } from "../../../shared/inspection";
import { Button } from "../../../shared/ui";
import type { ElementPath } from "../../../shared/ui-spec";
import { centerOn } from "../model/frame.ts";
import { PAD, Shot, type Size } from "./shot.tsx";
import { useSyncedScroll } from "./use-synced-scroll.ts";

/** 검수기는 비밀번호를 가리지 못하거나 찍는 데 실패하면 화면을 남기지 않는다. */
export const NO_IMAGE = "화면을 안전하게 찍지 못해 남기지 않았습니다.";

const SIDES = {
  design: {
    label: "설계",
    title: "text-design",
    ring: "border-design",
    missing: "설계에서 읽지 않은 요소입니다.",
  },
  actual: {
    label: "실제",
    title: "text-actual",
    ring: "border-actual-mk",
    missing: "실제에서 찾지 못했습니다.",
  },
} as const;

type PaneProps = {
  side: keyof typeof SIDES;
  screen: ScreenImage;
  imageBase: string;
  scale: number;
  path: ElementPath | null;
  /** 고른 요소의 자리를 두 화면 어디에서도 읽지 않았다 */
  nowhere: boolean;
  paneRef: RefObject<HTMLDivElement | null>;
  action?: React.ReactNode;
  onScroll(): void;
  onSize(size: Size): void;
};

function Pane(props: PaneProps) {
  const { side, screen, path, paneRef, action } = props;
  const { label, title, ring, missing } = SIDES[side];
  const box = path ? screen.values[path]?.box : undefined;
  let note = path && !box ? missing : "";
  if (props.nowhere) note = "이 요소의 자리는 읽지 않았습니다.";
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex h-8 shrink-0 items-center justify-between gap-2">
        <h3 className={`font-semibold ${title}`}>{label}</h3>
        {action}
      </div>
      <section
        ref={paneRef}
        aria-label={`${label} 화면`}
        // 이미지를 키보드로 굴릴 수 있어야 한다.
        // biome-ignore lint/a11y/noNoninteractiveTabindex: 스크롤 영역
        tabIndex={0}
        onScroll={props.onScroll}
        className="flex min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-sidebar"
      >
        {screen.image ? (
          <Shot
            src={`${props.imageBase}${screen.image}`}
            alt={`${label} 화면 이미지`}
            scale={props.scale}
            actualSize={path !== null}
            ring={box ? { box, className: ring } : null}
            onSize={props.onSize}
          />
        ) : (
          <p className="m-auto p-4 text-center text-muted-foreground">
            {NO_IMAGE}
          </p>
        )}
      </section>
      <p className="h-6 shrink-0 pt-1 text-muted-foreground text-xs">{note}</p>
    </div>
  );
}

const ORIGIN = { left: 0, top: 0 };

/** 요소를 고르면 두 창이 각자 그 요소를, 한쪽에 없으면 다른 쪽의 자리를 가운데에 둔다. */
function target(
  pane: HTMLElement | null,
  box: Box | undefined,
): { left: number; top: number } {
  if (!(pane && box)) return ORIGIN;
  const padded = { ...box, x: box.x + PAD, y: box.y + PAD };
  return centerOn(padded, {
    width: pane.clientWidth,
    height: pane.clientHeight,
  });
}

type ScreenPairProps = {
  design: ScreenImage;
  actual: ScreenImage;
  imageBase: string;
  /** `RunResult.deviceScaleFactor` */
  scale: number;
  /** 고른 요소. 없으면 페이지 전체를 폭에 맞춰 보여준다 */
  path: ElementPath | null;
  onShowAll(): void;
};

export function ScreenPair({
  design,
  actual,
  imageBase,
  scale,
  path,
  onShowAll,
}: ScreenPairProps) {
  const first = useRef<HTMLDivElement>(null);
  const second = useRef<HTMLDivElement>(null);
  const [panes] = useState(() => [first, second] as const);
  const { start, onScroll } = useSyncedScroll(panes);
  const [sizes, setSizes] = useState<(Size | undefined)[]>([]);
  const onSize = (index: number) => (size: Size) =>
    setSizes((all) => Object.assign([...all], { [index]: size }));
  /** 두 칸의 크기가 바뀔 때마다 는다. */
  const [resized, setResized] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => setResized((count) => count + 1));
    for (const pane of panes) {
      if (pane.current) observer.observe(pane.current);
    }
    return () => observer.disconnect();
  }, [panes]);

  // 이미지의 크기를 알게 되면 스크롤할 수 있는 길이가 생기고, 칸의 크기가 바뀌면 가운데가
  // 옮겨 가므로 다시 맞춘다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: sizes, resized 가 바뀔 때도 맞춘다
  useLayoutEffect(() => {
    const own = path ? design.values[path]?.box : undefined;
    const other = path ? actual.values[path]?.box : undefined;
    start([
      target(first.current, own ?? other),
      target(second.current, other ?? own),
    ]);
  }, [path, design, actual, start, sizes, resized]);

  const nowhere =
    path !== null && !(design.values[path] || actual.values[path]);
  // 자리를 모르면 전체를 보여준 채로 둔다.
  const focused = nowhere ? null : path;

  const showAll = () => {
    onShowAll();
    // 누른 버튼이 사라지므로 초점을 이미지에 둔다.
    first.current?.focus();
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: 안의 초점에서 Esc 를 받는다
    <div
      className="flex min-h-0 flex-1 gap-4 px-4 pt-2 pb-1"
      onKeyDown={(event) => {
        if (event.key === "Escape" && path) showAll();
      }}
    >
      <Pane
        side="design"
        screen={design}
        imageBase={imageBase}
        scale={scale}
        path={focused}
        nowhere={nowhere}
        paneRef={first}
        onScroll={() => onScroll(0)}
        onSize={onSize(0)}
      />
      <Pane
        side="actual"
        screen={actual}
        imageBase={imageBase}
        scale={scale}
        path={focused}
        nowhere={nowhere}
        paneRef={second}
        onScroll={() => onScroll(1)}
        onSize={onSize(1)}
        action={
          focused && (
            <Button size="sm" onClick={showAll}>
              전체 보기
            </Button>
          )
        }
      />
    </div>
  );
}
