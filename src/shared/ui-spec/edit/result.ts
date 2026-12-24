import type { Spec, SpecElement } from "../format/elements.ts";
import type { ElementKey, ElementPath } from "../format/primitives.ts";

/** 페이지와 컴포넌트 문서에서 편집이 바꾸는 부분 */
export interface Editable {
  spec: Spec;
  elementNames: Record<ElementKey, string>;
  elementSettings?: Record<ElementPath, unknown>;
}

export type EditFailure =
  "missingElement" | "rootElement" | "noContainer" | "noSpace" | "intoItself";

export type EditResult<D> =
  { ok: true; document: D } | { ok: false; reason: EditFailure };

/**
 * 자식을 받을 수 있는 요소인지. 컨테이너는 언제나 받는다.
 * 컴포넌트 참조는 원본에 따라 다르므로 부르는 쪽이 알려준다.
 */
export type AcceptsChildren = (element: SpecElement) => boolean;

export const isContainer: AcceptsChildren = (element) =>
  element.type === "Container";
