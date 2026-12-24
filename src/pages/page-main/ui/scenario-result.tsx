/* 시나리오 목록의 줄에 적는 마지막 검수 */
import {
  type ReadResult,
  useInspection,
  useRunResult,
  useRuns,
} from "../../../entities/inspection";
import {
  timeText,
  useChanged,
  verdictSummary,
} from "../../../features/inspection-result";
import { Icon, type IconName } from "../../../shared/ui";
import type { Id } from "../../../shared/ui-spec";

type Props = { projectId: Id; scenarioId: Id; picked: boolean };

function useLatest(projectId: Id, scenarioId: Id) {
  const list = useRuns(projectId, scenarioId);
  const run = list?.state === "ready" ? list.runs[0] : undefined;
  const read = useRunResult(projectId, scenarioId, run?.id);
  const state = useInspection();
  const own =
    state.phase !== "idle" &&
    state.projectId === projectId &&
    state.scenarioId === scenarioId;
  return { list, run, read, phase: own ? state.phase : undefined };
}

interface Mark {
  text: string;
  icon?: IconName;
  failed?: boolean;
}

function markOf({
  list,
  run,
  read,
  phase,
}: ReturnType<typeof useLatest>): Mark | null {
  if (phase === "preparing" || phase === "confirming") {
    return { text: "검수 준비 중" };
  }
  if (phase === "running") return { text: "검수 중" };
  if (phase === "interrupted") {
    return { text: "검수 중단됨", icon: "warning" };
  }
  const broken: ReadResult["state"] = "failed";
  if (list?.state === broken || read?.state === broken) {
    return { text: "결과를 읽지 못함", icon: "warning" };
  }
  if (list && !run) return { text: "검수 전" };
  if (read?.state !== "ready") return null;
  const { state, label } = verdictSummary(read.result);
  return state === "passed"
    ? { text: label, icon: "check" }
    : { text: label, icon: "close", failed: true };
}

/** 판정. 색 말고도 아이콘과 글자로 알린다. */
export function ScenarioMark({ projectId, scenarioId, picked }: Props) {
  const latest = useLatest(projectId, scenarioId);
  const result =
    latest.read?.state === "ready" ? latest.read.result : undefined;
  const changed = useChanged(projectId, scenarioId, result?.specHash);
  const mark = markOf(latest);
  if (!mark) return null;
  // `faded`는 `panel` 위에서만 쓴다.
  let tone = "text-muted-foreground";
  if (changed && !picked && !latest.phase) tone = "text-faded";
  else if (mark.failed) tone = "font-semibold text-actual";
  return (
    <span className={`flex shrink-0 items-center gap-1 text-xs ${tone}`}>
      {mark.icon && <Icon name={mark.icon} size={14} />}
      {mark.text}
    </span>
  );
}

/** 시각, 까닭이나 검사 안 한 수, '검수 후 바뀜' */
export function ScenarioNote({ projectId, scenarioId, picked }: Props) {
  const { run, read } = useLatest(projectId, scenarioId);
  const result = read?.state === "ready" ? read.result : undefined;
  const changed = useChanged(projectId, scenarioId, result?.specHash);
  if (!(run && result)) return null;
  const { note } = verdictSummary(result);
  const tone = changed && !picked ? "text-faded" : "text-muted-foreground";
  return (
    <>
      <span className={`block text-xs ${tone}`}>
        {timeText(run.finishedAt, Date.now())} 검수{note && `, ${note}`}
      </span>
      {changed && (
        <span className="block font-semibold text-xs">검수 후 바뀜</span>
      )}
    </>
  );
}
