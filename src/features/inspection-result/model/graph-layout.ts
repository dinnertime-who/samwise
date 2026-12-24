/* 결과 그래프의 자리. 가로는 실행 순서, 세로는 시나리오의 위치를 높이에 맞춰 줄인 값이다. */
import type { Id } from "../../../shared/ui-spec";

/** `done`은 검수 중에 지난 단계다. 판정은 끝난 뒤에 나온다. */
export type NodeState =
  "waiting" | "running" | "done" | "passed" | "failed" | "unknown";

export interface GraphNode {
  stepId: Id;
  name: string;
  state: NodeState;
  note: string;
}

export const NODE = { width: 210, height: 64 };
/** 노드 사이의 가로 간격 */
const GAP = 174;
const SIDE = 40;
/** 위아래에 남기는 자리 */
const EDGE = 27;

export interface Point {
  x: number;
  y: number;
}

export interface GraphLayout {
  width: number;
  /** 노드마다 왼쪽 위 자리 */
  nodes: Point[];
}

/** `positions`에 없는 단계는 가운데에 둔다. */
export function graphLayout(
  stepIds: readonly Id[],
  positions: Readonly<Record<Id, number>>,
  height: number,
): GraphLayout {
  const known = stepIds.flatMap((id) => positions[id] ?? []);
  const low = Math.min(...known);
  const range = Math.max(...known) - low;
  const room = Math.max(0, height - NODE.height - EDGE * 2);
  // 늘리지는 않는다. 좁게 놓인 시나리오는 그 간격대로 가운데에 모은다.
  const scale = range > room ? room / range : 1;
  const top = (height - NODE.height - (known.length ? range * scale : 0)) / 2;
  const middle = (height - NODE.height) / 2;
  const nodes = stepIds.map((id, index) => {
    const y = positions[id];
    return {
      x: SIDE + index * (NODE.width + GAP),
      y: y === undefined ? middle : top + (y - low) * scale,
    };
  });
  const last = nodes[nodes.length - 1];
  return { width: last ? last.x + NODE.width + SIDE : 0, nodes };
}

/** 앞 노드의 오른쪽에서 다음 노드의 왼쪽으로 가는 곡선. `middle`은 곡선의 가운데 점이다. */
export function linkPath(from: Point, to: Point) {
  const start = { x: from.x + NODE.width, y: from.y + NODE.height / 2 };
  const end = { x: to.x, y: to.y + NODE.height / 2 };
  const bend = (end.x - start.x) / 2;
  return {
    d: `M ${start.x} ${start.y} C ${start.x + bend} ${start.y} ${end.x - bend} ${end.y} ${end.x} ${end.y}`,
    arrow: `M ${end.x - 10} ${end.y - 9} L ${end.x} ${end.y} L ${end.x - 10} ${end.y + 9}`,
    middle: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
  };
}
