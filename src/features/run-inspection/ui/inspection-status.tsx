import { useEffect, useState } from "react";
import { errorLine } from "../../../entities/workspace";
import { readInspectionResult } from "../../../shared/api";
import { Icon, type IconName, Truncate } from "../../../shared/ui";
import type { Id } from "../../../shared/ui-spec";
import { type ResultLine, resultLine } from "../model/result-line";
import { useProjectInspection } from "./use-attempt";

interface Shown {
  icon?: IconName;
  text: string;
  detail?: string;
  failed?: boolean;
}

/** 보관한 결과를 읽는다. 읽는 동안은 null. */
function useResult(
  run: { projectId: Id; scenarioId: Id; runId: Id } | null,
): ResultLine | { error: string } | null {
  const [read, setRead] = useState<{
    runId: Id;
    value: ResultLine | { error: string };
  } | null>(null);
  const { projectId, scenarioId, runId } = run ?? {};
  useEffect(() => {
    if (!(projectId && scenarioId && runId)) return;
    readInspectionResult(projectId, scenarioId, runId).then(
      ({ result }) => setRead({ runId, value: resultLine(result) }),
      (error) => setRead({ runId, value: { error: errorLine(error) } }),
    );
  }, [projectId, scenarioId, runId]);
  return read && read.runId === runId ? read.value : null;
}

function resultShown(result: NonNullable<ReturnType<typeof useResult>>): Shown {
  if ("error" in result) {
    return {
      icon: "warning",
      text: "결과를 읽지 못했습니다",
      detail: result.error,
    };
  }
  const { passed, detail } = result;
  return passed
    ? { icon: "check", text: "통과", detail }
    : { icon: "close", text: "실패", detail, failed: true };
}

function shownOf(
  state: ReturnType<typeof useProjectInspection>,
  result: ReturnType<typeof useResult>,
): Shown | null {
  switch (state?.phase) {
    case "preparing":
      return { text: "검수 준비 중" };
    case "running":
      return { text: state.canceling ? "취소하는 중" : "검수 중" };
    case "canceled":
      return {
        icon: "warning",
        text: "취소함",
        detail: "이미 실행한 행동은 되돌리지 않습니다.",
      };
    case "interrupted":
      return {
        icon: "warning",
        text: "검수 중단됨",
        detail: state.reason,
        failed: true,
      };
    case "finished":
      return result && resultShown(result);
    default:
      return null;
  }
}

/** 이 시나리오의 검수가 지금 어떤지. 노드의 진행과 결과 화면이 생기기 전의 한 줄이다. */
export function InspectionStatus({
  projectId,
  scenarioId,
  className = "",
}: {
  projectId: Id;
  scenarioId: Id;
  className?: string;
}) {
  const current = useProjectInspection();
  const state =
    current?.projectId === projectId && current.scenarioId === scenarioId
      ? current
      : null;
  const result = useResult(
    state?.phase === "finished"
      ? { projectId, scenarioId, runId: state.run.id }
      : null,
  );

  const shown = shownOf(state, result);

  return (
    // 늘 있어야 바뀐 글을 화면 읽기 프로그램이 읽는다.
    <div
      role="status"
      className={`min-w-0 text-label leading-tight empty:sr-only ${className}`}
    >
      {shown && (
        <>
          <span
            className={`flex items-center gap-1 ${shown.failed ? "font-semibold text-actual" : "text-caption"}`}
          >
            {shown.icon && <Icon name={shown.icon} size={14} />}
            {shown.text}
          </span>
          {shown.detail && (
            <span className="block text-caption">
              <Truncate text={shown.detail} />
            </span>
          )}
        </>
      )}
    </div>
  );
}
