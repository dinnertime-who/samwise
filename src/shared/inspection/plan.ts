/*
 * 검수기가 브라우저를 열기 전에 만드는 실행 계획. 화면의 확인 창이 읽는다.
 */
import type {
  BaseElementType,
  ElementPath,
  FillValue,
  Id,
  RunProblem,
} from "../ui-spec/index.ts";

/** 행동과 기대 결과의 대상을 찾는 값. 페이지 id는 단계에 적는다 */
export interface ApprovalTarget {
  key: ElementPath;
  type: BaseElementType;
  /** 입력창은 라벨, 텍스트와 버튼은 글자, 컨테이너는 null */
  text: string | null;
  selector: string | null;
}

export type ApprovalExpectation =
  | { type: "path"; path: string }
  | { type: "visible"; target: ApprovalTarget }
  | { type: "text"; target: ApprovalTarget; text: string };

export type ApprovalAction =
  | { type: "click"; target: ApprovalTarget }
  | { type: "fill"; target: ApprovalTarget; value: FillValue };

export interface ApprovalStep {
  pageId: Id;
  /** 페이지의 URL 경로 */
  path: string;
  expectations: ApprovalExpectation[];
  /** 다음 단계로 가는 행동. 마지막 단계는 비어 있다 */
  actions: ApprovalAction[];
}

/**
 * 지난번에 확인한 것과 같은지 비교하는 값의 전부. 하나라도 다르면 다시 확인받는다.
 * 이름과 위치처럼 실행에 영향이 없는 값은 넣지 않는다.
 */
export interface Approval {
  /** 앞부분 경로까지 포함한 검수 주소 */
  url: string;
  accountName: string | null;
  steps: ApprovalStep[];
  /** 로그인 준비. 없으면 null */
  login: ApprovalStep[] | null;
}

export interface DisplayTarget {
  path: ElementPath;
  /** 바깥부터 ' / '로 이은 요소 이름. 이름이 없는 자리는 글자나 키 */
  name: string;
}

export type DisplayExpectation =
  | { type: "path"; path: string }
  | { type: "visible"; target: DisplayTarget }
  | { type: "text"; target: DisplayTarget; text: string };

export type DisplayAction =
  | { type: "click"; target: DisplayTarget }
  | { type: "fill"; target: DisplayTarget; value: FillValue };

export interface DisplayStep {
  stepId: Id;
  pageId: Id;
  pageName: string;
  path: string;
  expectations: DisplayExpectation[];
  actions: DisplayAction[];
}

export interface PlanDisplay {
  url: string;
  /** 검수 주소를 정한 곳 */
  urlFrom: "project" | "scenario";
  accountName: string | null;
  steps: DisplayStep[];
  login: DisplayStep[] | null;
}

export interface RunPlan {
  approval: Approval;
  display: PlanDisplay;
}

/** 검수를 시작할 수 없는 이유. 검수할 주소를 열기 전에 온다 */
export interface Refusal {
  problems: RunProblem[];
  /** `fonts/`에도 이 기기에도 없는 글꼴. 브라우저를 열어야 알 수 있어 `run` 뒤에 온다 */
  missingFonts: string[];
  noUrl: boolean;
  /** 이 검수기가 열지 않는 주소의 호스트 */
  nonLocalHost: string | null;
}
