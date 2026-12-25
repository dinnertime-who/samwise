import type {
  Editable,
  ElementKey,
  Size,
  SpecElement,
} from "../../../shared/ui-spec/index.ts";
import type { Box } from "./box.ts";

export const fixed = (value: number): Size => ({ mode: "fixed", value });

/** 요소의 값을 바꾼다. 그 종류에 없는 값은 주지 않는다. */
export function patchElement<D extends Editable>(
  document: D,
  key: ElementKey,
  props: Record<string, unknown>,
): D {
  const element = document.spec.elements[key];
  if (!element) return document;
  const next = {
    ...element,
    props: { ...element.props, ...props },
  } as SpecElement;
  const elements = { ...document.spec.elements, [key]: next };
  return { ...document, spec: { ...document.spec, elements } };
}

export function patchAll<D extends Editable>(
  document: D,
  patches: Iterable<readonly [ElementKey, Record<string, unknown>]>,
): D {
  let next = document;
  for (const [key, props] of patches) next = patchElement(next, key, props);
  return next;
}

export function setChildren<D extends Editable>(
  document: D,
  key: ElementKey,
  children: ElementKey[],
): D {
  const element = document.spec.elements[key];
  if (!element) return document;
  const next = { ...element, children } as SpecElement;
  const elements = { ...document.spec.elements, [key]: next };
  return { ...document, spec: { ...document.spec, elements } };
}

/**
 * 자유 배치 부모로 들어갈 때의 값. '채우기'는 채울 자리가 없으므로 지금 크기로 고정한다.
 * 놓은 컴포넌트의 크기가 원본을 따르고 있으면 그려진 크기(`shown`)로 알 수 있다.
 */
export function freeProps(
  element: SpecElement,
  box: Box,
  shown: { width: Size; height: Size } | null,
): Record<string, unknown> {
  const width = element.props.width ?? shown?.width;
  const height = element.props.height ?? shown?.height;
  return {
    x: Math.round(box.x),
    y: Math.round(box.y),
    absolute: false,
    ...(width?.mode === "fill" && { width: fixed(Math.ceil(box.width)) }),
    ...(height?.mode === "fill" && { height: fixed(Math.ceil(box.height)) }),
  };
}

/** 쌓는 부모로 들어갈 때의 값 */
export const stackedProps = () => ({ x: 0, y: 0, absolute: false });
