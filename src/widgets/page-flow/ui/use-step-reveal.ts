import { useReactFlow } from "@xyflow/react";
import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useLayoutEffect,
  useRef,
} from "react";
import type { Rect } from "../model/geometry";
import { CARD_WIDTH, type StepRFNode, thumbnailHeight } from "./step-node";

export function rectOf(node: StepRFNode): Rect & { id: string } {
  return {
    id: node.id,
    ...node.position,
    width: CARD_WIDTH,
    height: node.measured?.height ?? thumbnailHeight(node.data.viewport) + 100,
  };
}

/** 단계가 보이게 옮기고, 단계나 연결에 초점을 둔다. */
export function useStepReveal(
  wrapper: RefObject<HTMLDivElement | null>,
  shown: StepRFNode[],
  setShown: Dispatch<SetStateAction<StepRFNode[]>>,
) {
  const flow = useReactFlow<StepRFNode>();
  const pending = useRef<{ id: string; focus: boolean } | null>(null);
  const focusStep = (id: string) =>
    wrapper.current
      ?.querySelector<HTMLElement>(`[data-step-id="${CSS.escape(id)}"]`)
      ?.focus({ preventScroll: true });

  const arriving = useRef<string | null>(null);
  /** 방금 만든 연결은 캔버스에 그려진 다음(`connectionArrived`)에 초점을 받는다. */
  const focusConnection = (id: string) => {
    const label = wrapper.current?.querySelector<HTMLElement>(
      `[data-connection-id="${CSS.escape(id)}"]`,
    );
    arriving.current = label ? null : id;
    label?.focus({ preventScroll: true });
  };
  const connectionArrived = (id: string) => {
    if (arriving.current === id) focusConnection(id);
  };

  const reveal = (id: string) => {
    const node = flow.getNode(id);
    const pane = wrapper.current;
    if (!node || !pane?.clientWidth) return;
    const rect = rectOf(node);
    const { x, y, zoom } = flow.getViewport();
    const left = rect.x * zoom + x;
    const top = rect.y * zoom + y;
    const inside =
      left >= 8 &&
      top >= 8 &&
      left + rect.width * zoom <= pane.clientWidth - 8 &&
      top + rect.height * zoom <= pane.clientHeight - 8;
    if (inside) return;
    flow.setViewport({
      x: pane.clientWidth / 2 - (rect.x + rect.width / 2) * zoom,
      y: pane.clientHeight / 2 - (rect.y + rect.height / 2) * zoom,
      zoom,
    });
  };

  // 방금 놓거나 옮긴 단계는 캔버스에 담긴 다음에 보여준다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 담긴 단계가 바뀔 때만 본다
  useLayoutEffect(() => {
    const wanted = pending.current;
    // 크기를 재기 전의 노드는 숨겨져 있어 초점을 받지 못한다.
    if (!wanted || !shown.find((node) => node.id === wanted.id)?.measured)
      return;
    pending.current = null;
    reveal(wanted.id);
    if (wanted.focus) focusStep(wanted.id);
  }, [shown]);

  const request = (id: string, focus: boolean) => {
    pending.current = { id, focus };
    setShown((current) => [...current]);
  };

  return { request, reveal, focusStep, focusConnection, connectionArrived };
}
