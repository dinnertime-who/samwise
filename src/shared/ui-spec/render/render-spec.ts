import type { Spec } from "@json-render/core";
import {
  type BaseElement,
  createElement,
  type ElementPath,
  type Expansion,
  type Unresolved,
} from "../index.ts";
import type { ParentDirection } from "./element-style.ts";

/** 그릴 때 요소의 props에 더하는 값 */
export interface PlacedProps {
  path: ElementPath;
  parentDirection: ParentDirection;
  interactive: boolean;
  /** 이 자리에 보여줄, 그리지 못한 이유 */
  notice: string | null;
  /** 입력창에 채워 둘 값. 없으면 입력창의 값을 정하지 않는다 */
  value?: string;
}

export interface RenderOptions {
  interactive: boolean;
  unresolvedLabel: (unresolved: Unresolved) => string;
  /** 입력창에 채운 값. 주면 모든 입력창이 이 값을 보여주고, 빠진 입력창은 비운다 */
  values?: Record<ElementPath, string>;
}

/**
 * 넣은 자식을 받지 못하는 요소는 안에 이유를 적을 수 없으므로, 이유를 담은 빈 컨테이너로
 * 바꿔 그린다.
 */
function withoutChildSlot(
  element: BaseElement,
  problems: Unresolved[],
): BaseElement {
  const stray = problems.some(({ reason }) => reason === "strayChildren");
  if (!stray || element.type === "Container") return element;
  const box = createElement("Container");
  box.props.width = element.props.width;
  return box;
}

/** 펼친 스펙에 그리는 데 필요한 값을 더해 json-render 스펙으로 만든다. */
export function toRenderSpec(
  { spec, unresolved }: Expansion,
  { interactive, unresolvedLabel, values }: RenderOptions,
): Spec {
  const elements: Spec["elements"] = {};
  const problems = new Map<ElementPath, Unresolved[]>();
  for (const problem of unresolved) {
    problems.set(problem.path, [
      ...(problems.get(problem.path) ?? []),
      problem,
    ]);
  }

  const place = (path: ElementPath, parentDirection: ParentDirection) => {
    const source = spec.elements[path];
    if (!source) return;
    const here = problems.get(path) ?? [];
    const element = withoutChildSlot(source, here);
    const placed: PlacedProps = {
      path,
      parentDirection,
      interactive,
      notice: here.length ? here.map(unresolvedLabel).join("\n") : null,
      ...(values && element.type === "Input" && { value: values[path] ?? "" }),
    };
    elements[path] = {
      type: element.type,
      props: { ...element.props, ...placed },
      children: element.children,
    };
    if (element.type !== "Container") return;
    for (const child of element.children) {
      place(child, element.props.direction);
    }
  };

  place(spec.root, null);
  return { root: spec.root, elements };
}
