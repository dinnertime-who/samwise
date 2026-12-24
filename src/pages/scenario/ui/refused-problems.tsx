import {
  ProblemList,
  type Reach,
  useScenario,
} from "../../../features/edit-scenario";
import type { Id, RunProblem } from "../../../shared/ui-spec";

/** 검수기가 거절한 이유와 고칠 곳. 재생이 막혔을 때와 같은 목록이다. */
export function RefusedProblems({
  projectId,
  scenarioId,
  problems,
  reach,
}: {
  projectId: Id;
  scenarioId: Id;
  problems: RunProblem[];
  reach: Reach;
}) {
  const source = useScenario(projectId, scenarioId);
  if (!source) return null;
  return (
    <div className="-mx-4 [&>section]:border-t-0 [&>section]:pt-0">
      <ProblemList source={source} problems={problems} reach={reach} />
    </div>
  );
}
