/* 검수기의 서버와 설계 페이지가 주고받는 값 */

import type { ElementPath, Expansion, Id } from "../ui-spec/index.ts";
import type { FontFile } from "../ui-spec/render/fonts.ts";

/** 설계 페이지가 `spec.json`으로 받는, 이번 검수에 고정한 명세 */
export interface DesignSpec {
  pages: Record<Id, Expansion>;
  fonts: FontFile[];
}

/** 설계를 그릴 때 바꿔 넣을 값 */
export type DesignFill =
  /** 텍스트와 버튼의 변하는 글자 */
  | { type: "text"; text: string }
  /** 변하는 입력창의 값 */
  | { type: "inputValue"; value: string }
  /** 비밀번호를 다루는 입력창에 값이 있는 상태. 설계 페이지가 정해 둔 글자를 넣는다 */
  | { type: "inputEntered" };

export interface DesignRequest {
  pageId: Id;
  /** 실제 페이지의 `document.documentElement.lang`. 기본 글꼴이 언어를 따른다 */
  lang: string;
  fills: Record<ElementPath, DesignFill>;
}

export interface DesignPageApi {
  /** 페이지를 새로 그린다. 글꼴까지 다 그려지면 끝난다. 화면 크기는 뷰포트를 따른다 */
  show(request: DesignRequest): Promise<{ failedFonts: string[] }>;
}

declare global {
  interface Window {
    samwiseDesign?: DesignPageApi;
  }
}
