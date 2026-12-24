import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Viewport as ViewportTransform,
} from "@xyflow/react";
import {
  type Ref,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  Id,
  PageDocument,
  Position,
  Viewport,
  WorkspaceContents,
} from "../../../shared/ui-spec";
import { expansionOf } from "../model/expansions";
import {
  type Direction,
  findSpot,
  nearestInDirection,
  type Rect,
} from "../model/geometry";
import { useZoomingMark } from "../model/use-zooming-mark";
import {
  knownHeight,
  type PageActions,
  PageActionsContext,
  type PageFlowRFNode,
  PageNode,
} from "./page-node";
import { FIT_VIEW, MAX_ZOOM, MIN_ZOOM, ZoomBar } from "./zoom-bar";
import "./page-flow.css";

export interface PageFlowNode {
  id: string;
  position: Position;
  page: PageDocument;
  /** 페이지를 그리는 화면 크기 */
  viewport: Viewport;
}

export interface PageFlowHandle {
  /** 보이는 화면 가운데에서 가장 가까운 빈자리 */
  findSpot(size: Viewport): Position;
  /** 그 페이지가 보이게 캔버스를 옮긴다. `focus`면 초점도 둔다. */
  reveal(id: string, options?: { focus?: boolean }): void;
}

export interface PageFlowProps {
  /** 같은 키면 캔버스의 위치와 비율을 이어 간다. 앱을 다시 켜면 '전체 보기'다. */
  viewKey: string;
  nodes: PageFlowNode[];
  contents: WorkspaceContents;
  projectId: Id;
  selectedId: string | null;
  /** 주면 이 페이지들에 순서 번호를 붙여 강조하고 나머지는 흐리게 한다. */
  highlighted?: ReadonlyMap<string, number>;
  onSelect(id: string): void;
  onOpen(id: string): void;
  /** 옮기기 한 번. 끝난 뒤의 위치는 `nodes`가 알린다. */
  onMove(id: string, to: (from: Position) => Position): Promise<void>;
  onDelete(id: string): void;
  ref?: Ref<PageFlowHandle>;
}

const nodeTypes = { page: PageNode };

const remembered = new Map<string, ViewportTransform>();

function rectOf(node: PageFlowRFNode): Rect & { id: string } {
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

function Canvas({
  viewKey,
  nodes,
  contents,
  projectId,
  selectedId,
  highlighted,
  onSelect,
  onOpen,
  onMove,
  onDelete,
  ref,
}: PageFlowProps) {
  const flow = useReactFlow<PageFlowRFNode>();
  const wrapper = useRef<HTMLDivElement>(null);
  const markZooming = useZoomingMark(wrapper);
  const [saved] = useState(() => remembered.get(viewKey));
  /** 옮기기가 끝나면 늘어, 옮기지 못한 페이지가 제자리로 돌아온다. */
  const [revision, setRevision] = useState(0);
  const pending = useRef<{ id: string; focus: boolean } | null>(null);
  const tabStop = nodes.some((node) => node.id === selectedId)
    ? selectedId
    : nodes[0]?.id;

  const toNodes = (before: readonly PageFlowRFNode[]): PageFlowRFNode[] => {
    const previous = new Map(before.map((node) => [node.id, node]));
    return nodes.map(({ id, position, page, viewport }) => {
      const old = previous.get(id);
      return {
        ...old,
        id,
        type: "page",
        position: old?.dragging ? old.position : position,
        data: {
          name: page.name || "이름 없음",
          expansion: expansionOf(contents, page, projectId),
          viewport,
          selected: id === selectedId,
          tabStop: id === tabStop,
          order: highlighted?.get(id),
          dimmed: highlighted !== undefined && !highlighted.has(id),
        },
      };
    });
  };
  const [shown, setShown] = useState(() => toNodes([]));
  // biome-ignore lint/correctness/useExhaustiveDependencies: toNodes 는 이 값들로만 만든다
  useLayoutEffect(
    () => setShown(toNodes),
    [nodes, contents, projectId, selectedId, highlighted, revision],
  );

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
    reveal(wanted.id);
    if (wanted.focus) focusPage(wanted.id);
  }, [shown]);

  const request = (id: string, focus: boolean) => {
    pending.current = { id, focus };
    setShown((current) => [...current]);
  };

  useImperativeHandle(ref, () => ({
    findSpot: (size) => {
      const pane = wrapper.current;
      const center = flow.screenToFlowPosition({
        x:
          (pane?.getBoundingClientRect().left ?? 0) +
          (pane?.clientWidth ?? 0) / 2,
        y:
          (pane?.getBoundingClientRect().top ?? 0) +
          (pane?.clientHeight ?? 0) / 2,
      });
      return findSpot(flow.getNodes().map(rectOf), size, center);
    },
    reveal: (id, options) => request(id, options?.focus ?? false),
  }));

  const move = (id: string, to: (from: Position) => Position) =>
    onMove(id, to).finally(() => setRevision((count) => count + 1));

  const go = (id: string, direction: Direction) => {
    const rects = flow.getNodes().map(rectOf);
    const from = rects.find((rect) => rect.id === id);
    const next = from && nearestInDirection(rects, from, direction);
    if (!next) return;
    onSelect(next.id);
    reveal(next.id);
    focusPage(next.id);
  };

  // 페이지 노드는 늘 같은 객체를 받고, 부르는 순간의 값을 쓴다.
  const latest = useRef<PageActions>(null);
  latest.current = {
    go,
    nudge: (id, dx, dy) => {
      move(id, ({ x, y }) => ({ x: x + dx, y: y + dy })).then(() =>
        request(id, true),
      );
    },
    open: onOpen,
    remove: onDelete,
    focused: (id) => {
      onSelect(id);
      reveal(id);
    },
  };
  const actions = useMemo<PageActions>(
    () => ({
      go: (id, direction) => latest.current?.go(id, direction),
      nudge: (id, dx, dy) => latest.current?.nudge(id, dx, dy),
      open: (id) => latest.current?.open(id),
      remove: (id) => latest.current?.remove(id),
      focused: (id) => latest.current?.focused(id),
    }),
    [],
  );

  return (
    <PageActionsContext.Provider value={actions}>
      <div ref={wrapper} className="h-full w-full">
        <ReactFlow<PageFlowRFNode>
          aria-label="페이지 캔버스"
          nodes={shown}
          // 앱에는 밝은 화면만 있다. 두지 않으면 운영체제의 어두운 모드를 따른다.
          forceColorMode="light"
          nodeTypes={nodeTypes}
          onNodesChange={(changes) =>
            setShown((current) => changes.applyTo(current))
          }
          onNodeClick={(_, node) => {
            onSelect(node.id);
            focusPage(node.id);
          }}
          onNodeDoubleClick={(_, node) => onOpen(node.id)}
          onNodeDragStart={(_, node) => onSelect(node.id)}
          onNodeDragStop={(_, node) => {
            focusPage(node.id);
            const { x, y } = node.position;
            move(node.id, () => ({ x: Math.round(x), y: Math.round(y) }));
          }}
          onViewportChange={(viewport) => {
            remembered.set(viewKey, viewport);
            markZooming(viewport.zoom);
          }}
          defaultViewport={saved}
          fitView={!saved}
          fitViewOptions={FIT_VIEW}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          panOnScroll
          zoomOnDoubleClick={false}
          nodeDragThreshold={4}
          nodesConnectable={false}
          nodesFocusable={false}
          elementsSelectable={false}
          disableKeyboardA11y
          deleteKeyCode={null}
          selectionKeyCode={null}
          multiSelectionKeyCode={null}
          proOptions={{ hideAttribution: true }}
        >
          <ZoomBar />
        </ReactFlow>
      </div>
    </PageActionsContext.Provider>
  );
}

/** 페이지를 실제 크기로 그리고 줄여 보이는 캔버스. 보이는 페이지만 그린다. */
export function PageFlow(props: PageFlowProps) {
  return (
    <ReactFlowProvider key={props.viewKey}>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
