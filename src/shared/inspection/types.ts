/*
 * 검수기가 만들고 화면이 읽는 값. 검수기의 메시지와 결과 파일에 그대로 담기므로 JSON으로
 * 옮길 수 있는 값만 쓴다.
 */
import type { ElementMark, ElementPath } from "../ui-spec/index.ts";

/** 검수할 페이지의 펼친 요소 하나. 문서 순서(부모가 먼저)로 늘어놓는다. */
export type DesignElement = {
  path: ElementPath;
  /** 요소 이름 */
  name?: string;
  mark: ElementMark | null;
  /** 요소별 설정에 직접 지정한 선택자 */
  selector?: string;
  children: ElementPath[];
} & (
  | { type: "Container"; direction: "none" | "vertical" | "horizontal" }
  | { type: "Text" | "Button"; text: string }
  | { type: "Input"; label: string; inputType: "text" | "email" | "password" }
);

/** 검수가 다루는 종류. 사각형, 원, 선, 아이콘은 비교하지 않는다. */
export type DesignElementType = DesignElement["type"];

/** 실제 페이지에서 요소를 찾은 방법 */
export type FoundBy = "selector" | "samwiseId" | "kindAndText";

export type Match =
  | {
      path: ElementPath;
      status: "found";
      by: FoundBy;
      /** 같은 실제 요소를 가리키는 설계 요소는 같은 번호를 받는다 */
      target: number;
    }
  | {
      path: ElementPath;
      status: "notFound";
      /** noMethod: 선택자도 data-samwise-id도 없고 종류와 글자로 찾지 않는 요소 */
      reason: "none" | "multiple" | "noMethod";
      count: number;
    };

/** CSS 픽셀. 원점은 문서의 왼쪽 위다. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** sRGB 8비트와 0~1의 투명도. 완전히 투명한 색은 null로 적는다. */
export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface TextStyleValues {
  color: Rgba | null;
  fontSize: number;
  fontWeight: number;
  letterSpacing: number;
  underline: boolean;
}

/**
 * 요소의 글자. 비밀번호를 다루는 입력창에 값이 있으면 `entered`이고, 값과 거기서 나오는
 * 위치, 잘림, 글꼴은 담을 자리가 없다.
 */
export type MeasuredText = TextStyleValues &
  (
    | { entered: true }
    | {
        entered: false;
        /** 이어진 공백을 하나로 본 글자. 입력창은 값, 값이 없으면 안내 글자 */
        content: string;
        /** 입력창의 content가 값이면 true, 안내 글자면 false. 입력창이 아니면 null */
        isValue: boolean | null;
        /** 글자가 그려진 자리. 그려진 글자가 없으면 null */
        box: Box | null;
        truncated: boolean;
        /** 실제로 그려진 글꼴 이름. 이름순 */
        fonts: string[];
      }
  );

export interface BorderSide {
  width: number;
  color: Rgba;
}

export interface Borders {
  top: BorderSide | null;
  right: BorderSide | null;
  bottom: BorderSide | null;
  left: BorderSide | null;
}

/** 실제로 그려지는 모서리의 가로, 세로 반지름 */
export type Radius = [number, number];

export interface Corners {
  topLeft: Radius;
  topRight: Radius;
  bottomRight: Radius;
  bottomLeft: Radius;
}

export interface Shadow {
  color: Rgba;
  x: number;
  y: number;
  blur: number;
  spread: number;
  inset: boolean;
}

/** 설계와 실제에서 같은 함수로 읽고 정규화한 요소 하나의 값 */
export interface Measured {
  box: Box;
  /** 컨테이너이거나 글자가 없는 요소면 null */
  text: MeasuredText | null;
  background: Rgba | null;
  /** 부모들의 배경 위에 칠해 눈에 보이는 배경색. 뒤에 배경 그림이 있어 모르면 null */
  shownBackground: Rgba | null;
  borders: Borders;
  radius: Corners;
  shadows: Shadow[];
  /** 부모까지 곱한 값 */
  opacity: number;
  /** 자신과 부모의 필터. 바깥이 뒤에 온다 */
  filters: string[];
  /** 자신과 부모의 변형. 바깥이 뒤에 온다 */
  transforms: string[];
  pseudoElement: boolean;
  /** 화면 밖이라 보지 않으면 null */
  covered: boolean | null;
}

export type MeasuredElements = Record<ElementPath, Measured>;

/** 비교하는 값의 이름과 그 값의 형식 */
export interface ComparedValues {
  /**
   * x, y, width, height는 눈에 보이는 자리다. 텍스트와 칠하는 것이 없는 버튼은 글자가
   * 그려진 자리, 그 밖에는 요소의 상자다.
   */
  x: number;
  y: number;
  width: number;
  height: number;
  /** 변하는 목록 뒤의 요소에서 세로 위치 대신 보는, `relativeTo` 요소와의 거리 */
  offsetY: number;
  textX: number;
  textY: number;
  /** 입력창에 값이 있고 비밀번호를 다루면 null */
  content: string | null;
  color: Rgba | null;
  fonts: string[];
  fontSize: number;
  fontWeight: number;
  letterSpacing: number;
  underline: boolean;
  truncated: boolean;
  background: Rgba | null;
  borders: Borders;
  radius: Corners;
  shadows: Shadow[];
  opacity: number;
  filters: string[];
  transforms: string[];
  pseudoElement: boolean;
  covered: boolean;
}

export type ComparedProperty = keyof ComparedValues;

export type ValueMismatch = {
  [P in ComparedProperty]: {
    kind: "valueMismatch";
    path: ElementPath;
    property: P;
    design: ComparedValues[P];
    actual: ComparedValues[P];
    relativeTo?: ElementPath;
  };
}[ComparedProperty];

export type ScreenFailure =
  | ValueMismatch
  | {
      kind: "elementNotFound";
      path: ElementPath;
      reason: "none" | "multiple" | "noMethod";
      count: number;
    }
  | { kind: "sameElement"; paths: ElementPath[] }
  | { kind: "unstableScreen" };

export interface Unchecked {
  path: ElementPath;
  reason: /** 선택자를 지정하지 않은 컨테이너나 비교 제외 요소를 찾지 못함 */
  "noWayToFind" | "insideExcluded" | "insideDynamicList";
}

export interface ScreenComparison {
  failures: ScreenFailure[];
  unchecked: Unchecked[];
}
