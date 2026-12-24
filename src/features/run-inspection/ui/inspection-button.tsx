import { inspectingNow, useInspection } from "../../../entities/inspection";
import { useWorkspace, workspaceContents } from "../../../entities/workspace";
import type { InspectionState } from "../../../shared/api";
import { Button } from "../../../shared/ui";
import { type Id, resolveInspectionUrl } from "../../../shared/ui-spec";
import { cancel, requestFix, startFrom } from "../model/flow";

interface Action {
  type: "start" | "cancel" | "address";
  label: string;
  disabledReason?: string;
}

/** 검수 상태와 주소에 따라 버튼이 하는 일 */
function actionOf(
  state: InspectionState,
  scenarioId: Id,
  {
    address,
    otherName,
  }: { address: boolean; otherName: () => string | undefined },
): Action {
  const busy = inspectingNow(state);
  if (busy && state.phase !== "idle" && state.scenarioId === scenarioId) {
    return state.phase === "running" && state.canceling
      ? {
          type: "cancel",
          label: "취소하는 중",
          disabledReason: "검수를 취소하고 있습니다",
        }
      : { type: "cancel", label: "검수 취소" };
  }
  if (busy) {
    return {
      type: "start",
      label: "검수 시작",
      disabledReason: `'${otherName() || "다른"}' 시나리오를 검수하는 중입니다`,
    };
  }
  return address
    ? { type: "start", label: "검수 시작" }
    : { type: "address", label: "검수 주소 정하기" };
}

/** '검수 시작'과 '검수 취소'. 창은 `InspectionDialogs`가 띄운다. */
export function InspectionButton({
  projectId,
  scenarioId,
  again = false,
}: {
  projectId: Id;
  scenarioId: Id;
  /** 결과가 있는 화면에서는 시작을 '다시 검수'라고 부른다. */
  again?: boolean;
}) {
  const state = useInspection();
  const contents = useWorkspace(workspaceContents);
  const project = contents?.projects.find((item) => item.id === projectId);
  const scenario = project?.scenarios.find((item) => item.id === scenarioId);
  if (!project || !scenario) return null;

  const action = actionOf(state, scenarioId, {
    address: resolveInspectionUrl(project, scenario) !== null,
    otherName: () =>
      state.phase === "idle"
        ? undefined
        : contents?.projects
            .find((item) => item.id === state.projectId)
            ?.scenarios.find((item) => item.id === state.scenarioId)?.name,
  });

  const label =
    again && action.label === "검수 시작" ? "다시 검수" : action.label;

  return (
    <Button
      // 검수가 실행되면 화면이 옮겨 와 초점을 여기에 둔다.
      data-run-action=""
      variant={action.type === "start" ? "primary" : "secondary"}
      disabledReason={action.disabledReason}
      onClick={(event) => {
        if (action.type === "address") {
          requestFix({ scenarioId, spot: "address" });
        } else if (action.type === "cancel") cancel();
        else startFrom(event.currentTarget, { projectId, scenarioId });
      }}
    >
      {label}
    </Button>
  );
}
