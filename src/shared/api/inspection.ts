import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  Progress,
  Refusal,
  RunPlan,
  RunResult,
} from "../inspection/index.ts";
import type { StoreUnavailable } from "./secrets";
import type { Id } from "./types";

/** 시작 한 번. `attempt`는 확인 창의 답과 취소한 결과의 주소에 쓴다. */
export interface Attempt {
  attempt: Id;
  workspaceId: Id;
  projectId: Id;
  scenarioId: Id;
}

/** 시작하지 않은 이유. `url`은 검수 주소다. */
export type InspectionBlock =
  | { reason: "browserMissing" }
  | { reason: "passwordMissing"; roleId: Id; url: string }
  | {
      reason: "originMismatch";
      roleId: Id;
      url: string;
      registered: string;
      requested: string;
    }
  | {
      reason: "secretStore";
      roleId: Id;
      unavailable: StoreUnavailable;
      message: string;
    };

/** 보관한 결과 하나. `finishedAt`은 끝난 시각(ms)이다. */
export interface InspectionRun {
  id: Id;
  finishedAt: number;
}

export type InspectionState =
  | { phase: "idle" }
  /** 명세를 고정하고 계획을 만드는 중 */
  | ({ phase: "preparing" } & Attempt)
  /** 확인 창. `previous`는 지난번에 확인한 것이고 처음이면 null이다 */
  | ({
      phase: "confirming";
      plan: RunPlan;
      previous: RunPlan | null;
    } & Attempt)
  | ({
      phase: "running";
      display: RunPlan["display"];
      progress: Progress | null;
      canceling: boolean;
    } & Attempt)
  | ({ phase: "finished"; run: InspectionRun } & Attempt)
  /** `hasResult`면 `readCanceledInspectionResult`로 끝난 페이지까지 읽는다 */
  | ({ phase: "canceled"; hasResult: boolean } & Attempt)
  /** 검수 중단됨. 통과도 실패도 아니다 */
  | ({ phase: "interrupted"; reason: string } & Attempt)
  | ({ phase: "refused"; refusal: Refusal } & Attempt)
  | ({ phase: "blocked"; block: InspectionBlock } & Attempt);

/**
 * 저장된 명세로 시작한다. 고친 것은 먼저 저장해야 한다. 지난번에 확인한 것과 같으면 바로
 * 실행한다. 이미 검수 중이면 `inspectorBusy`다.
 */
export function startInspection(
  projectId: Id,
  scenarioId: Id,
): Promise<InspectionState> {
  return invoke("start_inspection", { projectId, scenarioId });
}

/** 확인 창에서 실행을 골랐다. */
export function confirmInspection(attempt: Id): Promise<InspectionState> {
  return invoke("confirm_inspection", { attempt });
}

/** 확인 창이면 그만두고, 진행 중이면 취소한다. */
export function cancelInspection(): Promise<InspectionState> {
  return invoke("cancel_inspection");
}

export function inspectionState(): Promise<InspectionState> {
  return invoke("inspection_state");
}

/** 상태가 바뀔 때마다 상태 전체가 온다. */
export function onInspectionChanged(
  listener: (state: InspectionState) => void,
): Promise<UnlistenFn> {
  return listen<InspectionState>("inspection-changed", (event) =>
    listener(event.payload),
  );
}

export interface InspectionResult {
  result: RunResult;
  /** 뒤에 결과의 이미지 파일 이름을 붙이면 `<img>`의 주소가 된다 */
  imageBase: string;
}

/** 최근 것부터 */
export function listInspectionResults(
  projectId: Id,
  scenarioId: Id,
): Promise<InspectionRun[]> {
  return invoke("list_inspection_results", { projectId, scenarioId });
}

export function readInspectionResult(
  projectId: Id,
  scenarioId: Id,
  runId: Id,
): Promise<InspectionResult> {
  return invoke("read_inspection_result", { projectId, scenarioId, runId });
}

/** 다음 검수를 실행하거나 앱을 다시 켜면 없어진다. */
export function readCanceledInspectionResult(): Promise<
  (InspectionResult & Attempt) | null
> {
  return invoke("read_canceled_inspection_result");
}

export type ChromiumState =
  | { state: "missing" }
  | {
      state: "downloading";
      /** `name`이 바뀌면 다음 파일이다. 크기는 바이트 */
      progress: { name: string; received: number; total: number } | null;
    }
  | { state: "installed" }
  | { state: "failed"; message: string };

export function chromiumState(): Promise<ChromiumState> {
  return invoke("chromium_state");
}

/** 시작하고 바로 돌아온다. 진행은 `onChromiumChanged`로 온다. */
export function downloadChromium(): Promise<ChromiumState> {
  return invoke("download_chromium");
}

export function cancelChromiumDownload(): Promise<void> {
  return invoke("cancel_chromium_download");
}

export function onChromiumChanged(
  listener: (state: ChromiumState) => void,
): Promise<UnlistenFn> {
  return listen<ChromiumState>("chromium-changed", (event) =>
    listener(event.payload),
  );
}
