import { type Node, type NodeProps, useViewportStore } from "@xyflow/react";
import {
  createContext,
  type KeyboardEvent,
  memo,
  useContext,
  useLayoutEffect,
  useRef,
} from "react";
import { unresolvedText } from "../../../features/edit-spec";
import type { Expansion, Viewport } from "../../../shared/ui-spec";
import { SpecFrame } from "../../../shared/ui-spec/render";
import type { Direction } from "../model/geometry";

export type PageNodeData = {
  name: string;
  expansion: Expansion;
  viewport: Viewport;
  selected: boolean;
  /** Tab 이 닿는 페이지 */
  tabStop: boolean;
  /** 강조한 흐름에서의 순서 */
  order?: number;
  /** 흐름을 강조하는 중인데 그 흐름에 없다 */
  dimmed: boolean;
};

export type PageFlowRFNode = Node<PageNodeData, "page">;

export interface PageActions {
  go(id: string, direction: Direction): void;
  nudge(id: string, dx: number, dy: number): void;
  open(id: string): void;
  remove(id: string): void;
  /** 키보드 초점이 닿았다 */
  focused(id: string): void;
}

export const PageActionsContext = createContext<PageActions | null>(null);

/** 화면 밖으로 이만큼(화면 px)까지는 그려 둔다. */
const OVERSCAN = 64;

/** 한 번 그려 본 높이. 내용이 화면 크기보다 길면 그만큼이다. */
const heights = new WeakMap<Expansion, Map<string, number>>();

export function knownHeight(
  expansion: Expansion,
  { width, height }: Viewport,
): number | undefined {
  return heights.get(expansion)?.get(`${width}x${height}`);
}

function rememberHeight(
  expansion: Expansion,
  { width, height }: Viewport,
  measured: number,
): void {
  const known = heights.get(expansion) ?? new Map<string, number>();
  known.set(`${width}x${height}`, measured);
  heights.set(expansion, known);
}

export const PageContent = memo(function PageContent({
  expansion,
  viewport,
}: {
  expansion: Expansion;
  viewport: Viewport;
}) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      if (element.offsetHeight >= viewport.height) {
        rememberHeight(expansion, viewport, element.offsetHeight);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [expansion, viewport]);
  return (
    <div ref={box}>
      <SpecFrame
        expansion={expansion}
        width={viewport.width}
        minHeight={viewport.height}
        interactive={false}
        unresolvedLabel={unresolvedText}
      />
    </div>
  );
});

/**
 * 캔버스에 보이는지. 높이를 모르는 페이지는 아래로 끝없다고 보고, 한 번 그려 높이를 안다.
 */
function useOnScreen(
  x: number,
  y: number,
  { expansion, viewport }: PageNodeData,
) {
  return useViewportStore(({ transform, width, height }) => {
    if (!width) return false;
    const [tx, ty, zoom] = transform;
    const pageHeight =
      knownHeight(expansion, viewport) ?? Number.POSITIVE_INFINITY;
    const left = x * zoom + tx;
    const top = y * zoom + ty;
    return (
      left < width + OVERSCAN &&
      left + viewport.width * zoom > -OVERSCAN &&
      top < height + OVERSCAN &&
      top + pageHeight * zoom > -OVERSCAN
    );
  });
}

export const DIRECTIONS: Record<string, [Direction, number, number]> = {
  ArrowLeft: ["left", -1, 0],
  ArrowRight: ["right", 1, 0],
  ArrowUp: ["up", 0, -1],
  ArrowDown: ["down", 0, 1],
};

/** 페이지에 초점이 있을 때 누른 키가 하는 일 */
function keyAction(
  actions: PageActions,
  id: string,
  { key, altKey, shiftKey }: KeyboardEvent,
): (() => void) | null {
  if (key === "Enter") return () => actions.open(id);
  if (key === "Delete" || key === "Backspace") return () => actions.remove(id);
  const arrow = DIRECTIONS[key];
  if (!arrow) return null;
  const [direction, dx, dy] = arrow;
  const step = shiftKey ? 100 : 10;
  if (altKey) return () => actions.nudge(id, dx * step, dy * step);
  return shiftKey ? null : () => actions.go(id, direction);
}

export function PageNode({
  id,
  data,
  positionAbsoluteX,
  positionAbsoluteY,
}: NodeProps<PageFlowRFNode>) {
  const { name, expansion, viewport, selected, order, dimmed } = data;
  const zoom = useViewportStore((state) => state.transform[2]);
  const visible = useOnScreen(positionAbsoluteX, positionAbsoluteY, data);
  const actions = useContext(PageActionsContext);
  const onKeyDown = (event: KeyboardEvent) => {
    if (!actions || event.metaKey || event.ctrlKey) return;
    const act = keyAction(actions, id, event);
    if (!act) return;
    event.preventDefault();
    event.stopPropagation();
    act();
  };
  /** 화면의 1px. 이름표와 테두리는 비율과 상관없이 같은 크기다. */
  const px = 1 / zoom;
  const highlighted = order !== undefined;
  const strong = selected || highlighted;
  const height = knownHeight(expansion, viewport) ?? viewport.height;

  let ring = { outline: `${px}px solid var(--input)`, boxShadow: "" };
  if (highlighted) {
    ring = { outline: `${2 * px}px solid var(--color-design)`, boxShadow: "" };
  } else if (selected) {
    ring = {
      outline: `${2 * px}px solid var(--color-design)`,
      boxShadow: `0 0 0 ${px}px var(--background)`,
    };
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: 안에 그린 페이지의 버튼과 입력창을 담는다
    <div
      role="button"
      tabIndex={data.tabStop ? 0 : -1}
      aria-label={highlighted ? `${order}번 ${name}` : name}
      aria-pressed={selected}
      data-page-id={id}
      onKeyDown={onKeyDown}
      onFocus={(event) => {
        if (event.currentTarget.matches(":focus-visible")) actions?.focused(id);
      }}
      className="relative"
      style={{
        outlineWidth: 2 * px,
        outlineOffset: (strong ? 5 : 2) * px,
      }}
    >
      <div
        aria-hidden="true"
        data-page-label
        className="absolute bottom-full left-0 flex items-center gap-1.5 pb-2"
        style={{
          width: viewport.width * zoom,
          transform: `scale(${px})`,
          transformOrigin: "bottom left",
        }}
      >
        {highlighted && (
          <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-sm bg-design px-1 font-semibold text-xs text-primary-foreground">
            {order}
          </span>
        )}
        <span
          className={`truncate ${strong ? "font-semibold text-foreground" : "text-muted-foreground"}`}
        >
          {name}
        </span>
      </div>
      <div
        inert
        aria-hidden="true"
        data-page-frame
        className={`pointer-events-none bg-background ${dimmed ? "opacity-45" : ""}`}
        style={{ width: viewport.width, height: visible ? undefined : height }}
      >
        {visible && <PageContent expansion={expansion} viewport={viewport} />}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ ...ring, outlineOffset: selected && !highlighted ? px : 0 }}
      />
    </div>
  );
}
