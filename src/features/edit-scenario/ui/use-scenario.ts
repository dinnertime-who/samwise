import {
  editDocument,
  useWorkspace,
  workspaceContents,
} from "../../../entities/workspace";
import {
  findRunProblems,
  type Id,
  type ProjectContents,
  type RunProblem,
  type ScenarioDocument,
  type WorkspaceContents,
} from "../../../shared/ui-spec";
import type { NameOf } from "../model/summary";
import { nameIn, pageContext } from "../model/targets";

export interface Scenario {
  contents: WorkspaceContents;
  project: ProjectContents;
  scenario: ScenarioDocument;
  problems: RunProblem[];
  /** 그 페이지의 요소 이름 */
  nameOn(pageId: Id): NameOf;
  /** 연 문서를 바꾼다. 부를 때마다 되돌리기 한 단계다. */
  change(next: ScenarioDocument): void;
}

/** 연 시나리오 문서와 그것을 읽는 데 필요한 것. 없으면 null. */
export function useScenario(projectId: Id, scenarioId: Id): Scenario | null {
  const contents = useWorkspace(workspaceContents);
  const project = contents?.projects.find((item) => item.id === projectId);
  const scenario = project?.scenarios.find((item) => item.id === scenarioId);
  if (!(contents && project && scenario)) return null;
  return {
    contents,
    project,
    scenario,
    problems: findRunProblems(contents, { projectId, scenarioId }),
    nameOn: (pageId) => {
      const page = project.pages.find((item) => item.id === pageId);
      return nameIn(page ? pageContext(contents, page, projectId) : null);
    },
    change: editDocument,
  };
}
