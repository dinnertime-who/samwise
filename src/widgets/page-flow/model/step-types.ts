import type { ReactNode, Ref } from "react";
import type { Expansion, Position, Viewport } from "../../../shared/ui-spec";

export interface StepFlowNode {
  id: string;
  position: Position;
  name: string;
  /** 페이지가 없으면 null */
  expansion: Expansion | null;
  viewport: Viewport;
  start: boolean;
  order?: number;
  lines: string[];
  warnings: string[];
}

export interface StepFlowEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  warning: boolean;
  name: string;
}

export interface StepSelection {
  type: "step" | "connection";
  id: string;
}

export interface StepFlowHandle {
  /**
   * `after` 단계의 오른쪽에서 가장 가까운 빈자리. `after`가 없으면 보이는 화면 가운데에서
   * 가장 가깝다.
   */
  findSpot(viewport: Viewport, after?: string): Position;
  /** 화면 좌표의 캔버스 위치. 캔버스 밖이면 null. */
  positionAt(clientX: number, clientY: number): Position | null;
  /** 그 단계가 보이게 캔버스를 옮긴다. `focus`면 초점도 둔다. */
  reveal(id: string, options?: { focus?: boolean }): void;
}

export interface StepFlowProps {
  /** 같은 키면 캔버스의 위치와 비율을 이어 간다. */
  viewKey: string;
  nodes: StepFlowNode[];
  edges: StepFlowEdge[];
  selection: StepSelection | null;
  onSelect(selection: StepSelection | null): void;
  /** 단계에서 Enter */
  onOpen(stepId: string): void;
  onMove(stepId: string, to: Position): void;
  /** 만든 연결의 id. 이을 수 없으면 null. */
  onConnect(from: string, to: string): string | null;
  onDelete(selection: StepSelection): void;
  /** 캔버스 왼쪽 위에 놓는 것 */
  children?: ReactNode;
  ref?: Ref<StepFlowHandle>;
}
