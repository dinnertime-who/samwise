import { useMemo, useRef, useState } from "react";
import {
  addStep,
  connect,
  graphOf,
  moveStep,
  removeConnection,
  removeStep,
  type Scenario,
} from "../../../features/edit-scenario";
import { rejectionText } from "../../../shared/lib/scenario-text.ts";
import { EmptyState, IconButton } from "../../../shared/ui";
import {
  executionOrder,
  type Id,
  type Position,
} from "../../../shared/ui-spec";
import {
  expansionOf,
  StepFlow,
  type StepFlowHandle,
  type StepSelection,
} from "../../../widgets/page-flow";
import { PlacePage } from "./place-page";

/** 화면에 들어오며 초점을 잃었으면 페이지를 놓는 버튼에 둔다. */
function focusEntry(element: HTMLElement | null): void {
  if (element && document.activeElement === document.body) {
    element.querySelector("button")?.focus();
  }
}

/** 단계를 놓고 잇는 가운데의 그래프 */
export function ScenarioGraph({
  viewKey,
  source,
  selection,
  onSelect,
  onOpenStep,
}: {
  viewKey: string;
  source: Scenario;
  selection: StepSelection | null;
  onSelect: (selection: StepSelection | null) => void;
  onOpenStep: (stepId: Id) => void;
}) {
  const { contents, project, scenario, problems, nameOn, change } = source;
  const flow = useRef<StepFlowHandle>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const graph = graphOf({
    scenario,
    pages: project.pages,
    problems,
    nameOn,
  });
  const key = JSON.stringify(graph);
  // 그래프의 글이 같고 페이지가 그대로면 노드를 다시 만들지 않는다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key`가 graph의 내용이다
  const nodes = useMemo(
    () =>
      graph.nodes.map(({ pageId, ...node }) => {
        const page = project.pages.find((item) => item.id === pageId);
        return {
          ...node,
          viewport: scenario.viewport,
          expansion: page ? expansionOf(contents, page, project.id) : null,
        };
      }),
    [key, contents, scenario.viewport],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key`가 graph의 내용이다
  const edges = useMemo(() => graph.edges, [key]);

  const select = (next: StepSelection | null) => {
    setRefused(null);
    onSelect(next);
  };

  const place = (pageId: Id, at?: Position) => {
    // 고른 단계가 없으면 흐름의 끝에 잇기 좋게 놓는다.
    const after =
      selection?.type === "step"
        ? selection.id
        : executionOrder(scenario).slice(-1)[0];
    const spot = at ?? flow.current?.findSpot(scenario.viewport, after);
    const added = addStep(scenario, pageId, spot ?? { x: 0, y: 0 });
    change(added.document);
    select({ type: "step", id: added.stepId });
    flow.current?.reveal(added.stepId, { focus: true });
  };

  const join = (from: Id, to: Id) => {
    const result = connect(scenario, from, to);
    if (!result.ok) {
      setRefused(rejectionText(result.rejection));
      return;
    }
    change(result.document);
    select({ type: "connection", id: result.connectionId });
  };

  const remove = ({ type, id }: StepSelection) => {
    change(
      type === "step"
        ? removeStep(scenario, id)
        : removeConnection(scenario, id),
    );
    select(null);
  };

  if (scenario.steps.length === 0) {
    return (
      <EmptyState
        description="아직 단계가 없습니다."
        action={
          <div ref={focusEntry}>
            <PlacePage
              pages={project.pages}
              label="시작 페이지 고르기"
              primary
              onPlace={place}
            />
          </div>
        }
      />
    );
  }

  return (
    <StepFlow
      ref={flow}
      viewKey={viewKey}
      nodes={nodes}
      edges={edges}
      selection={selection}
      onSelect={select}
      onOpen={onOpenStep}
      onMove={(stepId, to) => change(moveStep(scenario, stepId, to))}
      onConnect={join}
      onDelete={remove}
    >
      <div ref={focusEntry} className="absolute top-3 left-3 z-10">
        <PlacePage
          pages={project.pages}
          label="페이지 놓기"
          onPlace={place}
          positionAt={(x, y) => flow.current?.positionAt(x, y) ?? null}
        />
      </div>
      {refused && (
        <div
          role="alert"
          className="absolute top-3 left-1/2 z-10 flex max-w-120 -translate-x-1/2 items-center gap-2 rounded-box border border-field bg-panel py-1 pr-1 pl-3"
        >
          <span>{refused}</span>
          <IconButton
            icon="close"
            label="알림 닫기"
            onClick={() => setRefused(null)}
          />
        </div>
      )}
    </StepFlow>
  );
}
