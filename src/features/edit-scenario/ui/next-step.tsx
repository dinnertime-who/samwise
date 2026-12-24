import { rejectionText, stepName } from "../../../shared/lib/scenario-text.ts";
import { Field, MenuButton, Truncate } from "../../../shared/ui";
import type { Id } from "../../../shared/ui-spec";
import { connect, retarget } from "../model/operations";
import type { Scenario } from "./use-scenario";

/** 끌지 않고 다음 단계를 골라 잇는다. 이미 이었으면 도착 단계를 바꾼다. */
export function NextStep({
  source: { scenario, project, change },
  from,
  onConnected,
}: {
  source: Scenario;
  from: Id;
  onConnected: (connectionId: Id) => void;
}) {
  const line = scenario.connections.find((item) => item.from === from);
  const tryTo = (to: Id) =>
    line ? retarget(scenario, line.id, to) : connect(scenario, from, to);
  const items = scenario.steps
    .filter((step) => step.id !== from)
    .map((step) => {
      const result = tryTo(step.id);
      return {
        id: step.id,
        label: stepName(scenario, project.pages, step.id),
        checked: step.id === line?.to,
        disabledReason: result.ok ? undefined : rejectionText(result.rejection),
        onSelect: () => {
          if (!result.ok) return;
          change(result.document);
          onConnected(result.connectionId);
        },
      };
    });
  const shown = line
    ? stepName(scenario, project.pages, line.to)
    : "고르지 않음";

  return (
    <Field label="다음 페이지">
      {items.length > 0 ? (
        <MenuButton
          label="다음 페이지"
          trigger="field"
          width={288}
          sections={[{ id: "steps", items }]}
        >
          <Truncate text={shown} />
        </MenuButton>
      ) : (
        <span className="text-xs text-muted-foreground">
          페이지를 하나 더 놓으면 이을 수 있습니다.
        </span>
      )}
    </Field>
  );
}
