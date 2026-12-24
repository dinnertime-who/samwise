import { useMemo, useState } from "react";
import {
  useCanceledResult,
  useRunResult,
  useRunResults,
  useRuns,
} from "../../../entities/inspection";
import {
  initialSelection,
  type ResultSelection,
  useChanged,
} from "../../../features/inspection-result";
import type { Id } from "../../../shared/ui-spec";

/** 시나리오마다 보던 결과. 다른 화면에 갔다 와도 그 자리다. */
const viewed = new Map<
  string,
  {
    /** 고를 때의 가장 최근 결과. 새 검수가 끝나면 달라져 최근 것으로 돌아간다 */
    latest: Id;
    runId: Id;
    selection?: ResultSelection;
  }
>();

const NONE: Id[] = [];

/** 고른 결과와 그 안에서 고른 자리. `active`가 거짓이면 결과 내용을 읽지 않는다. */
export function useViewedRun(projectId: Id, scenarioId: Id, active: boolean) {
  const [, redraw] = useState(0);
  const list = useRuns(projectId, scenarioId);
  const canceled = useCanceledResult(projectId, scenarioId);
  const runs = list?.state === "ready" ? list.runs : null;
  const runIds = useMemo(
    () => (active && runs ? runs.map((run) => run.id) : NONE),
    [active, runs],
  );
  const results = useRunResults(projectId, scenarioId, runIds);

  const key = `${projectId}|${scenarioId}`;
  const latest = canceled?.attempt ?? runs?.[0]?.id;
  const memory = viewed.get(key);
  const kept = memory && memory.latest === latest ? memory : undefined;
  const picked = kept?.runId ?? latest;
  const partial = picked !== undefined && picked === canceled?.attempt;
  const stored = useRunResult(
    projectId,
    scenarioId,
    active && !partial ? picked : undefined,
  );
  const shown = partial ? canceled : stored;
  const result = shown?.state === "ready" ? shown.result : undefined;
  const changed = useChanged(
    projectId,
    scenarioId,
    active ? result?.specHash : undefined,
  );

  const remember = (runId: Id, selection?: ResultSelection) => {
    if (!latest) return;
    viewed.set(key, { latest, runId, selection });
    redraw((count) => count + 1);
  };

  return {
    list,
    runs,
    canceled,
    results,
    picked,
    shown,
    result,
    changed,
    hasRun: (runs?.length ?? 0) > 0 || canceled !== null,
    selection: result && (kept?.selection ?? initialSelection(result)),
    pick: (runId: Id) => remember(runId),
    select: (selection: ResultSelection) => {
      if (picked) remember(picked, selection);
    },
  };
}

export type ViewedRun = ReturnType<typeof useViewedRun>;
