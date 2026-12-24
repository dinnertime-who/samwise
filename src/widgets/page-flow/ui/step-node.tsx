import {
  Handle,
  type Node,
  type NodeProps,
  Position,
  useViewportStore,
} from "@xyflow/react";
import { createContext, type KeyboardEvent, useContext } from "react";
import { Icon } from "../../../shared/ui";
import type { Expansion, Viewport } from "../../../shared/ui-spec";
import type { Direction } from "../model/geometry";
import { DIRECTIONS, PageContent } from "./page-node";

/** 단계 노드의 폭(캔버스 px). 안의 페이지는 이 폭에 맞춰 줄여 그린다. */
export const CARD_WIDTH = 360;

/** 화면 밖으로 이만큼(화면 px)까지는 그려 둔다. */
const OVERSCAN = 64;

export type StepNodeData = {
  name: string;
  expansion: Expansion | null;
  viewport: Viewport;
  /** 시작 단계 */
  start: boolean;
  order?: number;
  /** 기대 결과 한 줄씩 */
  lines: string[];
  /** 고쳐야 하는 것 */
  warnings: string[];
  selected: boolean;
  tabStop: boolean;
  connectable: boolean;
};

export type StepRFNode = Node<StepNodeData, "step">;

export interface StepActions {
  go(id: string, direction: Direction): void;
  nudge(id: string, dx: number, dy: number): void;
  open(id: string): void;
  remove(id: string): void;
  clear(): void;
  focused(id: string): void;
}

export const StepActionsContext = createContext<StepActions | null>(null);

export const thumbnailHeight = ({ width, height }: Viewport) =>
  Math.round((CARD_WIDTH * height) / width);

function keyAction(
  actions: StepActions,
  id: string,
  { key, altKey, shiftKey }: KeyboardEvent,
): (() => void) | null {
  if (key === "Enter") return () => actions.open(id);
  if (key === "Escape") return () => actions.clear();
  if (key === "Delete" || key === "Backspace") return () => actions.remove(id);
  const arrow = DIRECTIONS[key];
  if (!arrow) return null;
  const [direction, dx, dy] = arrow;
  const step = shiftKey ? 100 : 10;
  if (altKey) return () => actions.nudge(id, dx * step, dy * step);
  return shiftKey ? null : () => actions.go(id, direction);
}

function useOnScreen(x: number, y: number, height: number): boolean {
  return useViewportStore(({ transform: [tx, ty, zoom], ...pane }) => {
    if (!pane.width) return false;
    const left = x * zoom + tx;
    const top = y * zoom + ty;
    return (
      left < pane.width + OVERSCAN &&
      left + CARD_WIDTH * zoom > -OVERSCAN &&
      top < pane.height + OVERSCAN &&
      top + height * zoom > -OVERSCAN
    );
  });
}

const HANDLE = "size-3! border-[1.5px]! border-mark! bg-background!";

export function StepNode({
  id,
  data,
  positionAbsoluteX,
  positionAbsoluteY,
}: NodeProps<StepRFNode>) {
  const { name, expansion, viewport, start, order, lines, warnings } = data;
  const zoom = useViewportStore((state) => state.transform[2]);
  const height = thumbnailHeight(viewport);
  const visible = useOnScreen(positionAbsoluteX, positionAbsoluteY, height);
  const actions = useContext(StepActionsContext);
  const onKeyDown = (event: KeyboardEvent) => {
    if (!actions || event.metaKey || event.ctrlKey) return;
    const act = keyAction(actions, id, event);
    if (!act) return;
    event.preventDefault();
    event.stopPropagation();
    act();
  };
  const label = [
    order === undefined ? name : `${order}번 ${name}`,
    start ? "시작" : "",
    lines.length > 0 ? `기대 결과 ${lines.join(", ")}` : "",
    ...warnings,
  ]
    .filter(Boolean)
    .join(". ");

  return (
    // biome-ignore lint/a11y/useSemanticElements: 안에 그린 페이지의 버튼과 입력창을 담는다
    <div
      role="button"
      tabIndex={data.tabStop ? 0 : -1}
      aria-label={label}
      aria-pressed={data.selected}
      data-step-id={id}
      onKeyDown={onKeyDown}
      onFocus={(event) => {
        if (event.currentTarget.matches(":focus-visible")) actions?.focused(id);
      }}
      className="rounded-xl"
      style={{
        width: CARD_WIDTH,
        outlineWidth: 2 / zoom,
        outlineOffset: (data.selected ? 4 : 2) / zoom,
      }}
    >
      <div
        className={`overflow-hidden rounded-xl border bg-background ${data.selected ? "border-design outline-2 outline-design outline-solid" : "border-input shadow-sm"}`}
      >
        <div
          inert
          aria-hidden="true"
          className="pointer-events-none overflow-hidden border-border border-b"
          style={{ height }}
        >
          {visible && expansion && (
            <div
              style={{
                width: viewport.width,
                transform: `scale(${CARD_WIDTH / viewport.width})`,
                transformOrigin: "top left",
              }}
            >
              <PageContent expansion={expansion} viewport={viewport} />
            </div>
          )}
        </div>
        <div aria-hidden="true" className="px-4 py-3">
          <div className="flex items-baseline gap-2">
            {order !== undefined && (
              <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-sm bg-foreground px-1 font-semibold text-xs text-primary-foreground">
                {order}
              </span>
            )}
            <span className="min-w-0 flex-1 truncate font-semibold text-base">
              {name}
            </span>
            {start && (
              <span className="shrink-0 text-xs text-muted-foreground">
                시작
              </span>
            )}
          </div>
          {lines.length > 0 && (
            <>
              <p className="mt-2.5 text-xs text-muted-foreground">기대 결과</p>
              {lines.map((line, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: 같은 줄이 둘일 수 있다
                <p key={index} className="truncate">
                  {line}
                </p>
              ))}
            </>
          )}
          {warnings.map((warning) => (
            <p key={warning} className="mt-1.5 flex gap-1 font-semibold">
              <Icon name="warning" size={14} className="mt-0.5" />
              {warning}
            </p>
          ))}
        </div>
      </div>
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={data.connectable}
        isConnectableStart={false}
        className={HANDLE}
        style={{ top: height / 2 }}
      />
      <Handle
        type="source"
        position={Position.Right}
        isConnectable={data.connectable}
        isConnectableEnd={false}
        className={HANDLE}
        style={{ top: height / 2 }}
      />
    </div>
  );
}
