/*
 * 페이지 안에서 읽은, 정규화하기 전의 값. `page/`의 함수는 글이 그대로 페이지로 가므로
 * 바깥의 이름을 하나도 쓰지 않는다. 설계와 실제를 같은 함수로 읽는다.
 */
import type { DesignElementType } from "../../../src/shared/inspection/index.ts";

export interface ReadTarget {
  element: Element;
  type: DesignElementType;
  /** 값을 읽지 않는 입력창. 비밀번호 종류인 입력창은 이 값과 상관없이 읽지 않는다 */
  secret: boolean;
}

export interface RawBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RawStyle {
  color: string;
  fontSize: string;
  fontWeight: string;
  letterSpacing: string;
  underline: boolean;
}

export type RawText = RawStyle &
  (
    | { source: "dom"; content: string; box: RawBox | null; truncated: boolean }
    /** 입력창. 글자가 그려진 자리는 CDP로 읽는다 */
    | {
        source: "field";
        content: string;
        isValue: boolean;
        contentBox: RawBox;
      }
    | { source: "secret" }
  );

export interface RawTextReading {
  text: RawText | null;
  /** 실제 그려진 글꼴을 물을 요소의 번호. `window.__samwiseProbe`의 순서다 */
  probes: number[];
}

export interface RawLooks {
  box: RawBox;
  background: string;
  /** 자신부터 불투명한 부모까지의 배경색. 그 사이에 배경 그림이 있으면 null */
  layers: string[] | null;
  borders: { width: string; style: string; color: string }[];
  radius: string[];
  shadows: { color: string; lengths: number[]; inset: boolean }[];
  opacity: number;
  filters: string[];
  transforms: string[];
  pseudoElement: boolean;
  covered: boolean | null;
}

export type RawElement = RawLooks & RawTextReading;

/** 읽는 함수들이 페이지 안에서 함께 쓰는 것 */
export interface PageKit {
  /** 색을 `color(srgb …)`로 바꾼다 */
  srgb(color: string): string;
  /** 그림자 영역과 slot을 넘는 부모 */
  parentOf(el: Element): Element | null;
  toDocument(rect: DOMRect): RawBox;
}

declare global {
  interface Window {
    __samwiseKit?: PageKit;
    __samwiseProbe?: Element[];
  }
}
