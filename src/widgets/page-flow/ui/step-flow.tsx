import {
  Background,
  type FinalConnectionState,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Viewport as ViewportTransform,
} from "@xyflow/react";
import {
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Position } from "../../../shared/ui-spec";
import {
  type Direction,
  findSpot,
  nearestInDirection,
} from "../model/geometry";
import type { StepFlowProps } from "../model/step-types";
import { useZoomingMark } from "../model/use-zooming-mark";
import {
  type EdgeActions,
  EdgeActionsContext,
  StepEdge,
  type StepRFEdge,
} from "./step-edge";
import {
  CARD_WIDTH,
  type StepActions,
  StepActionsContext,
  StepNode,
  type StepRFNode,
  thumbnailHeight,
} from "./step-node";
import { rectOf, useStepReveal } from "./use-step-reveal";
import { FIT_VIEW, MAX_ZOOM, MIN_ZOOM, ZoomBar } from "./zoom-bar";
import "./page-flow.css";

/** 노드 사이에 두는 간격. 연결선의 글이 들어간다. */
const GAP = 160;

const nodeTypes = { step: StepNode };
const edgeTypes = { step: StepEdge };

const remembered = new Map<string, ViewportTransform>();

/** 놓은 곳 아래의 단계. 연결점이 아니라 노드 위에 놓아도 잇는다. */
function stepUnder(event: MouseEvent | TouchEvent): string | null {
  const point = "changedTouches" in event ? event.changedTouches[0] : event;
  if (!point) return null;
  const hit = document.elementFromPoint(point.clientX, point.clientY);
  return hit?.closest("[data-step-id]")?.getAttribute("data-step-id") ?? null;
}

function Canvas({
  viewKey,
  nodes,
  edges,
  selection,
  onSelect,
  onOpen,
  onMove,
  onConnect,
  onDelete,
  children,
  ref,
}: StepFlowProps) {
  const flow = useReactFlow<StepRFNode, StepRFEdge>();
  const wrapper = useRef<HTMLDivElement>(null);
  const markZooming = useZoomingMark(wrapper);
  const [saved] = useState(() => remembered.get(viewKey));
  const [revision, setRevision] = useState(0);
  const selectedStep = selection?.type === "step" ? selection.id : null;
  const tabStop = nodes.some((node) => node.id === selectedStep)
    ? selectedStep
    : nodes[0]?.id;

  const toNodes = (before: readonly StepRFNode[]): StepRFNode[] => {
    const previous = new Map(before.map((node) => [node.id, node]));
    return nodes.map(({ id, position, ...data }) => {
      const old = previous.get(id);
      return {
        ...old,
        id,
        type: "step",
        position: old?.dragging ? old.position : position,
        data: {
          ...data,
          selected: id === selectedStep,
          tabStop: id === tabStop,
          connectable: true,
        },
      };
    });
  };
  const [shown, setShown] = useState(() => toNodes([]));
  // biome-ignore lint/correctness/useExhaustiveDependencies: toNodes 는 이 값들로만 만든다
  useLayoutEffect(() => setShown(toNodes), [nodes, selectedStep, revision]);

  const shownEdges = useMemo<StepRFEdge[]>(
    () =>
      edges.map(({ id, from, to, ...data }) => {
        const selected =
          selection?.type === "connection" && selection.id === id;
        return {
          id,
          type: "step",
          source: from,
          target: to,
          data: { ...data, selected },
          markerEnd: {
            type: MarkerType.Arrow,
            width: 16,
            height: 16,
            color: selected ? "var(--color-design)" : "var(--muted-foreground)",
          },
        };
      }),
    [edges, selection],
  );

  const { request, reveal, focusStep, focusConnection, connectionArrived } =
    useStepReveal(wrapper, shown, setShown);

  useImperativeHandle(ref, () => ({
    findSpot: (viewport, after) => {
      const size = {
        width: CARD_WIDTH,
        height: thumbnailHeight(viewport) + 140,
      };
      const node = after ? flow.getNode(after) : undefined;
      const bounds = wrapper.current?.getBoundingClientRect();
      const center = node
        ? {
            x: node.position.x + CARD_WIDTH + GAP + size.width / 2,
            y: node.position.y + size.height / 2,
          }
        : flow.screenToFlowPosition({
            x: (bounds?.left ?? 0) + (bounds?.width ?? 0) / 2,
            y: (bounds?.top ?? 0) + (bounds?.height ?? 0) / 2,
          });
      return findSpot(flow.getNodes().map(rectOf), size, center, GAP);
    },
    positionAt: (clientX, clientY) => {
      const hit = document.elementFromPoint(clientX, clientY);
      if (!hit || !wrapper.current?.contains(hit)) return null;
      const at = flow.screenToFlowPosition({ x: clientX, y: clientY });
      return { x: Math.round(at.x), y: Math.round(at.y) };
    },
    reveal: (id, options) => request(id, options?.focus ?? false),
  }));

  const move = (id: string, to: Position) => {
    onMove(id, to);
    setRevision((count) => count + 1);
  };

  const go = (id: string, direction: Direction) => {
    const rects = flow.getNodes().map(rectOf);
    const from = rects.find((rect) => rect.id === id);
    const next = from && nearestInDirection(rects, from, direction);
    if (!next) return;
    onSelect({ type: "step", id: next.id });
    reveal(next.id);
    focusStep(next.id);
  };

  // 노드와 연결선은 늘 같은 객체를 받고, 부르는 순간의 값을 쓴다.
  const latest = useRef<StepActions & EdgeActions>(null);
  latest.current = {
    go,
    nudge: (id, dx, dy) => {
      const node = flow.getNode(id);
      if (!node) return;
      const { x, y } = node.position;
      move(id, { x: x + dx, y: y + dy });
      request(id, true);
    },
    open: onOpen,
    remove: (id) => {
      const line = edges.find((edge) => edge.id === id);
      onDelete({ type: line ? "connection" : "step", id });
      // 연결은 출발 단계가, 단계는 그 자리의 다음 단계가 초점을 이어받는다.
      const at = nodes.findIndex((node) => node.id === id);
      const next = line ? line.from : (nodes[at + 1] ?? nodes[at - 1])?.id;
      if (next) focusStep(next);
    },
    clear: () => onSelect(null),
    focused: (id) => {
      onSelect({ type: "step", id });
      reveal(id);
    },
    select: (id) => onSelect({ type: "connection", id }),
    arrived: connectionArrived,
  };
  const actions = useMemo<StepActions & EdgeActions>(
    () => ({
      go: (id, direction) => latest.current?.go(id, direction),
      nudge: (id, dx, dy) => latest.current?.nudge(id, dx, dy),
      open: (id) => latest.current?.open(id),
      remove: (id) => latest.current?.remove(id),
      clear: () => latest.current?.clear(),
      focused: (id) => latest.current?.focused(id),
      select: (id) => latest.current?.select(id),
      arrived: (id) => latest.current?.arrived(id),
    }),
    [],
  );

  const connectEnd = (
    event: MouseEvent | TouchEvent,
    state: FinalConnectionState,
  ) => {
    const from = state.fromNode?.id;
    const to = state.toNode?.id ?? stepUnder(event);
    const made = from && to ? onConnect(from, to) : null;
    if (made) focusConnection(made);
  };

  return (
    <StepActionsContext.Provider value={actions}>
      <EdgeActionsContext.Provider value={actions}>
        <div ref={wrapper} className="relative h-full w-full">
          <ReactFlow<StepRFNode, StepRFEdge>
            aria-label="시나리오 그래프"
            nodes={shown}
            edges={shownEdges}
            // 앱에는 밝은 화면만 있다. 두지 않으면 운영체제의 어두운 모드를 따른다.
            forceColorMode="light"
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={(changes) =>
              setShown((current) => changes.applyTo(current))
            }
            onNodeClick={(_, node) => {
              onSelect({ type: "step", id: node.id });
              focusStep(node.id);
            }}
            onEdgeClick={(_, edge) => {
              onSelect({ type: "connection", id: edge.id });
              focusConnection(edge.id);
            }}
            onPaneClick={() => onSelect(null)}
            onNodeDragStart={(_, node) =>
              onSelect({ type: "step", id: node.id })
            }
            onNodeDragStop={(_, node) => {
              focusStep(node.id);
              move(node.id, node.position);
            }}
            onConnectEnd={connectEnd}
            connectionRadius={32}
            connectOnClick={false}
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
            nodesFocusable={false}
            edgesFocusable={false}
            elementsSelectable={false}
            disableKeyboardA11y
            deleteKeyCode={null}
            selectionKeyCode={null}
            multiSelectionKeyCode={null}
            proOptions={{ hideAttribution: true }}
          >
            <Background gap={20} size={1} color="var(--color-dot)" />
            <ZoomBar />
          </ReactFlow>
          {children}
        </div>
      </EdgeActionsContext.Provider>
    </StepActionsContext.Provider>
  );
}

/** 단계를 노드로 놓고 잇는 캔버스. 보이는 노드의 페이지만 그린다. */
export function StepFlow(props: StepFlowProps) {
  return (
    <ReactFlowProvider key={props.viewKey}>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
