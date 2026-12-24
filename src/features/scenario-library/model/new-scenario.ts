import { freeName } from "../../../shared/lib/names.ts";
import {
  createScenario,
  createStep,
  type Id,
  type ScenarioDocument,
} from "../../../shared/ui-spec";

/** 시작 페이지의 단계 하나를 둔 새 시나리오 */
export function newScenario(
  taken: Iterable<string>,
  startPageId: Id,
): ScenarioDocument {
  const step = createStep(startPageId);
  return {
    ...createScenario({ name: freeName("새 시나리오", taken) }),
    startStepId: step.id,
    steps: [step],
  };
}
