import {
  BaseEdge,
  type Edge,
  EdgeLabelRenderer,
  type EdgeProps,
  getBezierPath,
} from "@xyflow/react";
import { createContext, useContext, useEffect } from "react";
import { Icon } from "../../../shared/ui";

export type StepEdgeData = {
  label: string;
  /** 고쳐야 하는 연결 */
  warning: boolean;
  /** 화면 읽기 프로그램이 읽는 이름 */
  name: string;
  selected: boolean;
};

export type StepRFEdge = Edge<StepEdgeData, "step">;

export interface EdgeActions {
  select(id: string): void;
  remove(id: string): void;
  clear(): void;
  /** 연결이 캔버스에 그려졌다. */
  arrived(id: string): void;
}

export const EdgeActionsContext = createContext<EdgeActions | null>(null);

export function StepEdge({
  id,
  data,
  markerEnd,
  ...ends
}: EdgeProps<StepRFEdge>) {
  const [path, x, y] = getBezierPath(ends);
  const actions = useContext(EdgeActionsContext);
  useEffect(() => actions?.arrived(id), [actions, id]);
  if (!data) return null;
  const { label, warning, selected, name } = data;
  return (
    <>
      <BaseEdge
        path={path}
        markerEnd={markerEnd}
        style={{
          stroke: selected ? "var(--color-design)" : "var(--color-mark)",
          strokeWidth: selected ? 2 : 1.5,
        }}
      />
      <EdgeLabelRenderer>
        <button
          type="button"
          aria-label={`${name}: ${label}`}
          aria-pressed={selected}
          data-connection-id={id}
          onClick={(event) => {
            // WebKit은 버튼을 마우스로 눌러도 초점을 주지 않는다.
            event.currentTarget.focus({ preventScroll: true });
            actions?.select(id);
          }}
          onKeyDown={(event) => {
            if (event.key === "Delete" || event.key === "Backspace") {
              event.preventDefault();
              actions?.remove(id);
            } else if (event.key === "Escape") {
              event.preventDefault();
              actions?.clear();
            }
          }}
          onFocus={(event) => {
            if (event.currentTarget.matches(":focus-visible")) {
              actions?.select(id);
            }
          }}
          className={`nodrag nopan pointer-events-auto absolute flex h-7.5 items-center gap-1 whitespace-nowrap rounded-full border px-3 shadow-sm ${
            selected
              ? "border-design bg-design font-semibold text-primary-foreground"
              : "border-input bg-background text-foreground"
          }`}
          style={{
            transform: `translate(-50%, -50%) translate(${x}px, ${y}px)`,
          }}
        >
          {warning && <Icon name="warning" size={14} />}
          {label}
        </button>
      </EdgeLabelRenderer>
    </>
  );
}
