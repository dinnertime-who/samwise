import { useEffect } from "react";
import { useStore } from "zustand";
import type { Id } from "../../shared/ui-spec/index.ts";
import {
  needResult,
  needRuns,
  type ReadResult,
  resultsStore,
  runKey,
  scenarioKey,
} from "./model/results.ts";
import { inspectionStore } from "./model/store.ts";

export type {
  CanceledResult,
  ReadResult,
  RunList,
} from "./model/results.ts";
export { forgetAllResults, forgetResultsExcept } from "./model/results.ts";
export {
  fetchChromium,
  inspectingNow,
  inspectionNow,
  watchInspection,
} from "./model/store.ts";

export function useInspection() {
  return useStore(inspectionStore, (state) => state.inspection);
}

export function useChromium() {
  return useStore(inspectionStore, (state) => state.chromium);
}

/** 검수의 상태가 바뀔 때마다 부른다. */
export function subscribeInspection(listener: () => void): () => void {
  return inspectionStore.subscribe(listener);
}

/** 보관한 검수의 목록. 최근 것부터. 읽는 중이면 undefined */
export function useRuns(projectId: Id, scenarioId: Id) {
  const list = useStore(
    resultsStore,
    (state) => state.lists[scenarioKey(projectId, scenarioId)],
  );
  // 비워지면(워크스페이스를 바꾸면) 다시 읽는다.
  useEffect(() => {
    if (!list) needRuns(projectId, scenarioId);
  }, [projectId, scenarioId, list]);
  return list;
}

/** 보관한 결과 하나. `runId`가 없거나 읽는 중이면 undefined */
export function useRunResult(
  projectId: Id,
  scenarioId: Id,
  runId: Id | undefined,
): ReadResult | undefined {
  const key = runId && runKey(projectId, scenarioId, runId);
  const result = useStore(resultsStore, (state) =>
    key ? state.results[key] : undefined,
  );
  useEffect(() => {
    if (runId && !result) void needResult(projectId, scenarioId, runId);
  }, [projectId, scenarioId, runId, result]);
  return result;
}

/** 보관한 결과 여럿. 읽지 않은 것은 읽는다. */
export function useRunResults(
  projectId: Id,
  scenarioId: Id,
  runIds: readonly Id[],
): Record<Id, ReadResult | undefined> {
  const results = useStore(resultsStore, (state) => state.results);
  useEffect(() => {
    for (const runId of runIds) {
      void needResult(projectId, scenarioId, runId);
    }
  }, [projectId, scenarioId, runIds]);
  return Object.fromEntries(
    runIds.map((id) => [id, results[runKey(projectId, scenarioId, id)]]),
  );
}

/** 이 시나리오의 취소한 결과. 없으면 null */
export function useCanceledResult(projectId: Id, scenarioId: Id) {
  return useStore(resultsStore, ({ canceled }) =>
    canceled?.projectId === projectId && canceled.scenarioId === scenarioId
      ? canceled
      : null,
  );
}
