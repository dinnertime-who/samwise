/**
 * 검수 결과를 읽는 곳. 화면이 필요한 것만 읽어 둔다. 결과 파일은 한 번 쓰면 바뀌지 않으므로
 * 읽은 내용은 다시 읽지 않고, 목록만 검수가 끝날 때 다시 읽는다.
 */
import { createStore } from "zustand/vanilla";
import {
  type Attempt,
  type InspectionResult,
  type InspectionRun,
  isAppError,
  listInspectionResults,
  readCanceledInspectionResult,
  readInspectionResult,
} from "../../../shared/api/index.ts";
import type { Id } from "../../../shared/ui-spec/index.ts";
import { BROKEN, checkResult } from "./check-result.ts";
import { inspectionStore } from "./store.ts";

export type ReadResult =
  ({ state: "ready" } & InspectionResult) | { state: "failed"; reason: string };

export type RunList =
  | { state: "ready"; runs: InspectionRun[] }
  | { state: "failed"; reason: string };

export type CanceledResult = Attempt & ReadResult;

export const resultsStore = createStore<{
  lists: Record<string, RunList>;
  results: Record<string, ReadResult>;
  /** 취소한 검수의 끝난 페이지까지의 결과. 다음 검수를 실행하면 없어진다 */
  canceled: CanceledResult | null;
}>()(() => ({ lists: {}, results: {}, canceled: null }));

export const scenarioKey = (projectId: Id, scenarioId: Id) =>
  `${projectId}|${scenarioId}`;
export const runKey = (projectId: Id, scenarioId: Id, runId: Id) =>
  `${scenarioKey(projectId, scenarioId)}|${runId}`;

/** 워크스페이스가 바뀌면 늘어, 늦게 온 답을 버린다. */
let generation = 0;
/** 시나리오마다 마지막으로 보낸 목록 요청 */
const asked = new Map<string, number>();
const reading = new Set<string>();

const reasonOf = (error: unknown) =>
  isAppError(error) ? `${BROKEN} (${error.message})` : BROKEN;

export async function loadRuns(projectId: Id, scenarioId: Id): Promise<void> {
  const key = scenarioKey(projectId, scenarioId);
  const call = (asked.get(key) ?? 0) + 1;
  asked.set(key, call);
  const at = generation;
  let list: RunList;
  try {
    const runs = await listInspectionResults(projectId, scenarioId);
    list = { state: "ready", runs };
  } catch (error) {
    list = { state: "failed", reason: reasonOf(error) };
  }
  if (at !== generation || asked.get(key) !== call) return;
  resultsStore.setState(({ lists, results }) => {
    // 목록에서 빠진 결과는 버린다.
    const kept = new Set(
      list.state === "ready"
        ? list.runs.map((run) => runKey(projectId, scenarioId, run.id))
        : [],
    );
    return {
      lists: { ...lists, [key]: list },
      results: Object.fromEntries(
        Object.entries(results).filter(
          ([id]) => !id.startsWith(`${key}|`) || kept.has(id),
        ),
      ),
    };
  });
}

/** 목록을 읽은 적이 없으면 읽는다. */
export function needRuns(projectId: Id, scenarioId: Id): void {
  if (!asked.has(scenarioKey(projectId, scenarioId))) {
    void loadRuns(projectId, scenarioId);
  }
}

function read({ result, imageBase }: InspectionResult): ReadResult {
  const checked = checkResult(result);
  return checked.ok
    ? { state: "ready", result: checked.result, imageBase }
    : { state: "failed", reason: checked.reason };
}

export async function needResult(
  projectId: Id,
  scenarioId: Id,
  runId: Id,
): Promise<void> {
  const key = runKey(projectId, scenarioId, runId);
  if (resultsStore.getState().results[key] || reading.has(key)) return;
  reading.add(key);
  const at = generation;
  let value: ReadResult;
  try {
    value = read(await readInspectionResult(projectId, scenarioId, runId));
  } catch (error) {
    value = { state: "failed", reason: reasonOf(error) };
  }
  if (at !== generation) return;
  reading.delete(key);
  resultsStore.setState(({ results }) => ({
    results: { ...results, [key]: value },
  }));
}

/** 다른 워크스페이스의 결과를 섞지 않는다. */
export function forgetAllResults(): void {
  generation += 1;
  asked.clear();
  reading.clear();
  resultsStore.setState({ lists: {}, results: {}, canceled: null });
}

/** 지운 시나리오의 것을 버린다. `alive`는 남아 있는 `scenarioKey`다. */
export function forgetResultsExcept(alive: ReadonlySet<string>): void {
  const { lists } = resultsStore.getState();
  const gone = [...asked.keys()].filter((key) => !alive.has(key));
  if (gone.length === 0) return;
  for (const key of gone) asked.delete(key);
  const owner = (id: string) => id.slice(0, id.lastIndexOf("|"));
  resultsStore.setState(({ results }) => ({
    lists: Object.fromEntries(
      Object.entries(lists).filter(([key]) => alive.has(key)),
    ),
    results: Object.fromEntries(
      Object.entries(results).filter(([id]) => alive.has(owner(id))),
    ),
  }));
}

async function readCanceled(): Promise<void> {
  const at = generation;
  const { attempt } = inspectionStore.getState().inspection as Attempt;
  try {
    const canceled = await readCanceledInspectionResult();
    if (at !== generation || canceled?.attempt !== attempt) return;
    const { result, imageBase, ...rest } = canceled;
    resultsStore.setState({
      canceled: { ...rest, ...read({ result, imageBase }) },
    });
  } catch (error) {
    if (at !== generation) return;
    const state = inspectionStore.getState().inspection;
    if (state.phase !== "canceled") return;
    const { phase: _, hasResult: __, ...owner } = state;
    resultsStore.setState({
      canceled: { ...owner, state: "failed", reason: reasonOf(error) },
    });
  }
}

/** 마지막으로 처리한 검수의 상태. 같은 시작의 같은 단계는 한 번만 본다. */
let seen = "";

inspectionStore.subscribe(({ inspection }) => {
  if (inspection.phase === "idle") return;
  const next = `${inspection.attempt}:${inspection.phase}`;
  if (next === seen) return;
  seen = next;
  if (inspection.phase === "running") {
    resultsStore.setState({ canceled: null });
  } else if (inspection.phase === "finished") {
    void loadRuns(inspection.projectId, inspection.scenarioId);
  } else if (inspection.phase === "canceled" && inspection.hasResult) {
    void readCanceled();
  }
});
