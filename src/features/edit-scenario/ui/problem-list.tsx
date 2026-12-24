import { problemText } from "../../../shared/lib/scenario-text.ts";
import { Button, Icon, PanelSection } from "../../../shared/ui";
import type { RunProblem } from "../../../shared/ui-spec";
import { actionHolder } from "../model/graph";
import type { Scenario } from "./use-scenario";

/** 문제를 고칠 수 있는 곳 */
export interface Reach {
  onSelect: (selection: { type: "step" | "connection"; id: string }) => void;
  onOpenPage: (pageId: string) => void;
}

function go(
  problem: RunProblem,
  { scenario }: Scenario,
  { onSelect, onOpenPage }: Reach,
): { label: string; to?: string; run: () => void } | null {
  if (problem.scenarioId !== scenario.id) return null;
  if (problem.reason === "unresolvedPlace") {
    return { label: "페이지 열기", run: () => onOpenPage(problem.pageId) };
  }
  // 기대 결과가 가리키지 않는 없는 요소는 연결의 행동에서 고친다.
  const holder = actionHolder(scenario, problem);
  if (
    holder &&
    problem.reason === "missingElement" &&
    !scenario.steps.some(
      (step) =>
        step.id === problem.stepId &&
        step.expectations.some(
          (item) => "target" in item && item.target === problem.path,
        ),
    )
  ) {
    return {
      label: "연결 보기",
      to: holder,
      run: () => onSelect({ type: "connection", id: holder }),
    };
  }
  if ("stepId" in problem) {
    const id = problem.stepId;
    return {
      label: "단계 보기",
      to: id,
      run: () => onSelect({ type: "step", id }),
    };
  }
  if ("connectionId" in problem) {
    const id = problem.connectionId;
    return {
      label: "연결 보기",
      to: id,
      run: () => onSelect({ type: "connection", id }),
    };
  }
  return null;
}

/** 재생과 검수를 막는 이유와 고칠 곳으로 가는 버튼 */
export function ProblemList({
  source,
  problems,
  reach,
  here,
}: {
  source: Scenario;
  problems: RunProblem[];
  reach: Reach;
  /** 지금 보고 있는 단계나 연결. 그곳으로 가는 버튼은 두지 않는다. */
  here?: string;
}) {
  if (problems.length === 0) return null;
  return (
    <PanelSection title="재생과 검수를 막는 이유">
      <ul>
        {problems.map((problem) => {
          const action = go(problem, source, reach);
          return (
            <li key={JSON.stringify(problem)} className="mb-2 flex gap-1.5">
              <Icon name="warning" size={14} className="mt-0.5" />
              <div className="min-w-0">
                <p className="break-words">
                  {problemText(problem, source.scenario, source.project)}
                </p>
                {action && !(here && action.to === here) && (
                  <Button variant="text" onClick={action.run}>
                    {action.label}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </PanelSection>
  );
}
