import { useEffect, useRef } from "react";
import { useRovingFocus } from "../../../shared/lib/use-roving-focus";
import { Icon, type IconName, Truncate } from "../../../shared/ui";
import type { Id } from "../../../shared/ui-spec";
import {
  type GraphNode,
  graphLayout,
  linkPath,
  NODE,
  type NodeState,
  type Point,
} from "../model/graph-layout.ts";

const HEIGHT = 180;

const STATE: Record<NodeState, { icon: IconName; text: string }> = {
  waiting: { icon: "minus", text: "text-muted-foreground" },
  running: { icon: "chevron-right", text: "font-semibold text-design" },
  done: { icon: "check", text: "text-muted-foreground" },
  passed: { icon: "check", text: "text-muted-foreground" },
  failed: { icon: "close", text: "text-actual" },
  unknown: { icon: "help", text: "text-muted-foreground" },
};

type ResultGraphProps = {
  /** 실행 순서. 앞뒤 노드를 선으로 잇는다 */
  nodes: readonly GraphNode[];
  /** 단계마다 지금 시나리오에서의 세로 위치. 지워진 단계는 없다 */
  positions: Readonly<Record<Id, number>>;
  /** 들어오는 연결선이 실패한 단계 */
  failedInto?: Id | null;
  selected: Id | null;
  onSelect(stepId: Id): void;
};

function Link({
  from,
  to,
  failed,
}: {
  from: Point;
  to: Point;
  failed: boolean;
}) {
  const { d, arrow, middle } = linkPath(from, to);
  return (
    <g
      className={failed ? "text-actual" : "text-muted-foreground"}
      stroke="currentColor"
      strokeWidth={failed ? 2 : 1.5}
      fill="none"
      data-failed={failed || undefined}
    >
      <path d={d} />
      <path d={arrow} />
      {failed && (
        <g transform={`translate(${middle.x} ${middle.y})`}>
          <circle r="9" className="fill-background" />
          <path d="m-3.5-3.5 7 7m0-7-7 7" />
        </g>
      )}
    </g>
  );
}

function Node({
  node,
  at,
  selected,
  brokenInto,
  ...rest
}: {
  node: GraphNode;
  at: Point;
  selected: boolean;
  brokenInto: boolean;
} & React.ComponentProps<"button">) {
  const { icon, text } = STATE[node.state];
  const border =
    node.state === "failed"
      ? "border-2 border-actual px-5.25 pt-2.25"
      : "border border-input px-5.5 pt-2.5 shadow-xs";
  const quiet =
    selected && text.includes("text-muted-foreground")
      ? "text-muted-foreground"
      : text;
  return (
    <button
      {...rest}
      type="button"
      aria-pressed={selected}
      data-running={node.state === "running" || undefined}
      className={`absolute flex flex-col overflow-hidden rounded-xl text-left ${selected ? "bg-pick" : "bg-background"} ${border}`}
      style={{ left: at.x, top: at.y, ...NODE }}
    >
      <span className="flex w-full min-w-0 font-semibold">
        <Truncate text={node.name} />
      </span>
      {/* 글이 자주 바뀌어도 크기가 그대로이게 두 줄의 자리 안에서만 바뀐다. */}
      <span
        className={`flex w-full min-w-0 items-start gap-1.5 leading-4 ${quiet}`}
      >
        <Icon name={icon} size={14} className="mt-px" />
        <span className="line-clamp-2 min-w-0">{node.note}</span>
      </span>
      {brokenInto && <span className="sr-only">, 들어오는 연결에서 실패</span>}
    </button>
  );
}

export function ResultGraph({
  nodes,
  positions,
  failedInto,
  selected,
  onSelect,
}: ResultGraphProps) {
  const ids = nodes.map((node) => node.stepId);
  const container = useRef<HTMLDivElement>(null);
  const running = nodes.find((node) => node.state === "running")?.stepId;
  // 진행 중인 노드가 넘친 자리에 있으면 보이게 굴린다.
  useEffect(() => {
    if (!running) return;
    container.current
      ?.querySelector("[data-running]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [running]);
  const layout = graphLayout(ids, positions, HEIGHT);
  const { containerProps, itemProps } = useRovingFocus({
    keys: ids,
    preferred: selected ?? undefined,
    axis: "both",
    onMove: onSelect,
  });

  return (
    <div ref={container} className="shrink-0 overflow-x-auto overflow-y-hidden">
      <div
        {...containerProps}
        role="toolbar"
        aria-label="검수한 단계"
        className="relative"
        style={{ width: layout.width, height: HEIGHT }}
      >
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          width={layout.width}
          height={HEIGHT}
        >
          {layout.nodes.slice(1).map((to, index) => (
            <Link
              key={ids[index + 1]}
              from={layout.nodes[index] as Point}
              to={to}
              failed={ids[index + 1] === failedInto}
            />
          ))}
        </svg>
        {nodes.map((node, index) => (
          <Node
            {...itemProps(node.stepId)}
            key={node.stepId}
            node={node}
            at={layout.nodes[index] as Point}
            selected={node.stepId === selected}
            brokenInto={node.stepId === failedInto}
            onClick={() => onSelect(node.stepId)}
          />
        ))}
      </div>
    </div>
  );
}
