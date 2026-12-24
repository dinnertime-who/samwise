/*
 * 검수기가 `result.json`에 쓰고 화면이 읽는 결과. 이미지는 같은 폴더의 파일 이름으로 적는다.
 * 좌표(`Measured.box` 등)는 문서 왼쪽 위에서 잰 CSS px이고, 이미지는 문서 전체를
 * `deviceScaleFactor`배로 찍은 것이다.
 */
import type { ElementPath, Id, Viewport } from "../ui-spec/index.ts";
import type { DisplayAction, DisplayExpectation } from "./plan.ts";
import type {
  DesignElement,
  MeasuredElements,
  ScreenFailure,
  Unchecked,
} from "./types.ts";

export const RESULT_FORMAT_VERSION = 1;

/** 동작 실패의 이유 */
export type ActionFailureReason =
  /** 페이지를 열지 못함 */
  | { kind: "unreachable" }
  /** 다음 페이지(시작이면 시작 페이지)의 URL 경로에 도착하지 못함 */
  | { kind: "pathNotReached" }
  /** 도착했지만 기대 결과가 틀림. 틀린 것은 `expectations`의 `met` */
  | { kind: "expectationFailed" }
  /** 마지막 행동 전에 이미 도착할 단계의 기대 결과가 모두 맞음 */
  | { kind: "alreadySatisfied" }
  | {
      kind: "targetNotFound";
      path: ElementPath;
      reason: "none" | "multiple" | "noMethod";
      count: number;
    }
  /** 대상이 가려졌거나 꺼져 있어 누르거나 입력할 수 없음 */
  | { kind: "notActionable"; path: ElementPath }
  | { kind: "actionFailed"; path: ElementPath }
  /** 비밀번호를 비밀번호 종류가 아닌 입력창에 넣으려 함 */
  | { kind: "notPasswordInput"; path: ElementPath }
  /** 확인받은 출처가 아닌 곳으로 이동함 */
  | { kind: "otherOrigin"; url: string }
  | { kind: "newTab" }
  | { kind: "dialog" }
  /** 값을 읽는 동안 페이지가 계속 바뀜 */
  | { kind: "pageChanged" };

/** 동작 실패가 난 자리 */
export type FailureAt =
  | { type: "connection"; connectionId: Id; fromStepId: Id; toStepId: Id }
  | { type: "page"; stepId: Id };

export interface ActionFailure {
  /** 로그인 준비의 실패. `at`은 로그인 시나리오의 자리이고 모든 페이지가 확인 못 함이다 */
  login: boolean;
  at: FailureAt;
  reason: ActionFailureReason;
  /** 하려던 행동. 행동 뒤에 도착한 페이지의 실패에도 있고, 시작 페이지의 실패면 비어 있다 */
  actions: DisplayAction[];
  /** 기대한 결과와 멈춘 때에 맞았는지 */
  expectations: (DisplayExpectation & { met: boolean })[];
  /** 멈춘 때의 주소. `?`와 `#` 뒤는 뺀다 */
  url: string;
  /** 멈춘 순간의 화면. 안전하게 찍지 못했으면 null */
  screenshot: string | null;
}

export interface ScreenImage {
  /** 안전하게 찍지 못했으면 null */
  image: string | null;
  values: MeasuredElements;
}

export interface ScreenResult {
  /** 펼친 페이지의 요소. 실패의 경로를 이름으로 보여줄 때 쓴다 */
  elements: DesignElement[];
  failures: ScreenFailure[];
  unchecked: Unchecked[];
  design: ScreenImage;
  actual: ScreenImage;
}

export type PageVerdict = "passed" | "failed" | "unknown";

export interface PageResult {
  stepId: Id;
  pageId: Id;
  pageName: string;
  /** unknown: 확인 못 함. 동작 실패나 취소로 화면을 비교하지 못함 */
  verdict: PageVerdict;
  /** 도착해서 모두 맞은 기대 결과. 맨 앞은 URL 경로다. 확인 못 함이면 비어 있다 */
  expectations: DisplayExpectation[];
  screen: ScreenResult | null;
}

export interface RunResult {
  formatVersion: typeof RESULT_FORMAT_VERSION;
  outcome: "finished" | "canceled";
  /** ms */
  startedAt: number;
  finishedAt: number;
  url: string;
  accountName: string | null;
  /** 검수에 쓴 명세의 `scenarioHash` */
  specHash: string;
  viewport: Viewport;
  deviceScaleFactor: number;
  /** 취소했으면 null */
  verdict: "passed" | "failed" | null;
  /** 검사 안 한 요소의 수 */
  uncheckedCount: number;
  /** 동작 실패. 처음 하나에서 멈춘다 */
  failure: ActionFailure | null;
  /** 실행 순서 */
  pages: PageResult[];
}

export type ProgressPhase =
  "opening" | "expecting" | "settling" | "comparing" | "acting";

export interface Progress {
  stepId: Id;
  /** 로그인 준비의 단계면 true. `stepId`는 로그인 시나리오의 것이다 */
  login: boolean;
  phase: ProgressPhase;
  /** 지금 기다리는 것 */
  waitingFor?: string;
  /** 이 기다림을 시작한 시각(ms) */
  since: number;
}
