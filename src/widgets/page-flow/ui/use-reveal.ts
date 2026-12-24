import { useReactFlow } from "@xyflow/react";
import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useLayoutEffect,
  useRef,
} from "react";
import type { Rect } from "../model/geometry";
import { knownHeight, type PageFlowRFNode } from "./page-node";
import { MIN_ZOOM } from "./zoom-bar";

/** 캔버스에서 그 페이지가 차지하는 자리 */
export function rectOf(node: PageFlowRFNode): Rect & { id: string } {
  const { viewport, expansion } = node.data;
  return {
    id: node.id,
    ...node.position,
    width: viewport.width,
    height:
      node.measured?.height ??
      knownHeight(expansion, viewport) ??
      viewport.height,
  };
}

/** 페이지가 보이게 캔버스를 옮기고 초점을 준다. */
export function useReveal(
  wrapper: RefObject<HTMLDivElement | null>,
  shown: PageFlowRFNode[],
  setShown: Dispatch<SetStateAction<PageFlowRFNode[]>>,
) {
  const flow = useReactFlow<PageFlowRFNode>();
  const pending = useRef<{
    id: string;
    focus: boolean;
    keepView: boolean;
  } | null>(null);
  /** 캔버스를 옮기지 않고 초점을 주는 중인 페이지 */
  const quiet = useRef<string | null>(null);

  const focusPage = (id: string) =>
    wrapper.current
      ?.querySelector<HTMLElement>(`[data-page-id="${CSS.escape(id)}"]`)
      ?.focus({ preventScroll: true });

  const reveal = (id: string) => {
    const node = flow.getNode(id);
    const pane = wrapper.current;
    if (!node || !pane?.clientWidth) return;
    const { clientWidth: width, clientHeight: height } = pane;
    const rect = rectOf(node);
    const { x, y, zoom } = flow.getViewport();
    const left = rect.x * zoom + x;
    const top = rect.y * zoom + y;
    const inside =
      left >= 8 &&
      top >= 32 &&
      left + rect.width * zoom <= width - 8 &&
      top + rect.height * zoom <= height - 8;
    if (inside) return;
    // 지금 비율로 들어가지 않을 때만 줄인다.
    const next = Math.max(
      MIN_ZOOM,
      Math.min(zoom, (width - 96) / rect.width, (height - 128) / rect.height),
    );
    flow.setViewport({
      x: width / 2 - (rect.x + rect.width / 2) * next,
      y: height / 2 - (rect.y + rect.height / 2) * next,
      zoom: next,
    });
  };

  // 방금 만들거나 옮긴 페이지는 캔버스에 담긴 다음에 보여준다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 담긴 페이지가 바뀔 때만 본다
  useLayoutEffect(() => {
    const wanted = pending.current;
    // 크기를 재기 전의 노드는 숨겨져 있어 초점을 받지 못한다.
    if (!wanted || !shown.find((node) => node.id === wanted.id)?.measured)
      return;
    pending.current = null;
    if (!wanted.keepView) reveal(wanted.id);
    if (!wanted.focus) return;
    if (wanted.keepView) quiet.current = wanted.id;
    focusPage(wanted.id);
    quiet.current = null;
  }, [shown]);

  const request = (id: string, focus: boolean, keepView = false) => {
    pending.current = { id, focus, keepView };
    setShown((current) => [...current]);
  };

  return { reveal, focusPage, request, quiet };
}
