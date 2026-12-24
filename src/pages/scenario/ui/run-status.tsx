import type { ReactNode } from "react";
import { useRunResult } from "../../../entities/inspection";
import { verdictSummary } from "../../../features/inspection-result";
import { Button, Icon, Truncate } from "../../../shared/ui";
import type { Id } from "../../../shared/ui-spec";
import { useOwnInspection } from "./use-own-inspection";
import { VerdictMark } from "./verdict-mark";

const note = (text: string) => (
  <span className="flex items-center gap-1 text-muted-foreground">
    <Icon name="warning" size={14} />
    {text}
  </span>
);

/** 편집과 재생 탭에서 보는 이 시나리오의 검수. 끝났으면 결과로 가는 버튼을 둔다. */
export function RunStatus({
  projectId,
  scenarioId,
  onShowResult,
}: {
  projectId: Id;
  scenarioId: Id;
  onShowResult: () => void;
}) {
  const state = useOwnInspection(projectId, scenarioId);
  const finished = state?.phase === "finished" ? state.run.id : undefined;
  const read = useRunResult(projectId, scenarioId, finished);

  let shown: ReactNode = null;
  let ended = false;
  if (state?.phase === "preparing") shown = "검수 준비 중";
  else if (state?.phase === "running") {
    shown = state.canceling ? "취소하는 중" : "검수 중";
  } else if (state?.phase === "canceled") {
    shown = note("취소함");
    ended = state.hasResult;
  } else if (state?.phase === "interrupted") {
    shown = (
      <>
        {note("검수 중단됨")}
        <span className="flex max-w-32 text-muted-foreground">
          <Truncate text={state.reason} />
        </span>
      </>
    );
    ended = true;
  } else if (read?.state === "failed") {
    shown = note("결과를 읽지 못함");
    ended = true;
  } else if (read) {
    shown = <VerdictMark verdict={verdictSummary(read.result)} />;
    ended = true;
  }

  return (
    <div className="flex shrink-0 items-center gap-2 text-xs leading-tight">
      {/* 늘 있어야 바뀐 글을 화면 읽기 프로그램이 읽는다. */}
      <div role="status" className="min-w-0 empty:sr-only">
        {shown}
      </div>
      {ended && (
        <Button variant="text" onClick={onShowResult}>
          결과 보기
        </Button>
      )}
    </div>
  );
}
