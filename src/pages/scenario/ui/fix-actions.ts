import { showAlert } from "../../../entities/workspace";
import type { Scenario } from "../../../features/edit-scenario";
import { requestFix } from "../../../features/run-inspection";
import { expandSpec, type Id, pageHost } from "../../../shared/ui-spec";

/** 지워진 것은 고치러 갈 수 없어 이유를 적는다. */
export function fixActions(source: Scenario) {
  const { contents, project, scenario } = source;
  return {
    onSetSelector(pageId: Id, path: string) {
      const page = project.pages.find((item) => item.id === pageId);
      if (!page) {
        showAlert(
          "페이지가 지워져 선택자를 지정할 수 없습니다. 다시 검수해 주세요.",
        );
        return;
      }
      const { spec } = expandSpec(contents, pageHost(page, project.id));
      if (!Object.keys(spec.elements).includes(path)) {
        showAlert(
          `'${page.name || "이름 없음"}' 페이지에서 지워진 요소입니다. 다시 검수해 주세요.`,
        );
        return;
      }
      requestFix({ pageId, path });
    },
    onFixExpectations(stepId: Id) {
      if (!scenario.steps.some((step) => step.id === stepId)) {
        showAlert("시나리오에서 지워진 단계입니다. 다시 검수해 주세요.");
        return;
      }
      requestFix({
        scenarioId: scenario.id,
        spot: { type: "step", id: stepId },
      });
    },
  };
}
