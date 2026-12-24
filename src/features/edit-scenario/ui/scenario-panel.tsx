import type { StepSelection } from "../model/selection";
import { ConnectionPanel } from "./connection-panel";
import type { Reach } from "./problem-list";
import { SettingsPanel } from "./settings-panel";
import { StepPanel } from "./step-panel";
import type { Scenario } from "./use-scenario";

/** 선택한 단계나 연결의 설정. 선택이 없으면 시나리오 설정이다. */
export function ScenarioPanel({
  source,
  selection,
  onSelect,
  onOpenPage,
  onEditRole,
  onOpenProject,
}: {
  source: Scenario;
  selection: StepSelection | null;
  onSelect: (selection: StepSelection | null) => void;
  onOpenPage: (pageId: string) => void;
  /** 권한 창을 연다. null이면 새 권한이다. */
  onEditRole: (roleId: string | null) => void;
  /** 프로젝트 주소를 정하는 창을 연다. */
  onOpenProject: () => void;
}) {
  const { scenario } = source;
  const reach: Reach = { onSelect, onOpenPage };
  const removed = () => onSelect(null);
  if (selection?.type === "step") {
    const step = scenario.steps.find((item) => item.id === selection.id);
    if (step) {
      return (
        <StepPanel
          key={step.id}
          source={source}
          step={step}
          onRemoved={removed}
          {...reach}
        />
      );
    }
  }
  if (selection?.type === "connection") {
    const line = scenario.connections.find((item) => item.id === selection.id);
    if (line) {
      return (
        <ConnectionPanel
          key={line.id}
          source={source}
          line={line}
          onRemoved={removed}
          {...reach}
        />
      );
    }
  }
  return (
    <SettingsPanel
      key={scenario.id}
      source={source}
      onEditRole={onEditRole}
      onOpenProject={onOpenProject}
      {...reach}
    />
  );
}
