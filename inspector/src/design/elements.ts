import {
  type DesignElement,
  givenName,
} from "../../../src/shared/inspection/index.ts";
import {
  allowedMarks,
  type BaseElement,
  type ElementPath,
  type ElementSetting,
  type Expansion,
} from "../../../src/shared/ui-spec/index.ts";

/** 비교하는 요소의 값. 도형과 아이콘은 비교하지 않아 null이다. */
function typed(element: BaseElement) {
  switch (element.type) {
    case "Container":
      return { type: element.type, direction: element.props.direction };
    case "Input": {
      const { label, inputType } = element.props;
      return { type: element.type, label, inputType };
    }
    case "Text":
    case "Button":
      return { type: element.type, text: element.props.text };
    default:
      return null;
  }
}

/** 펼친 페이지의 요소를 부모가 먼저 오게 늘어놓는다. */
export function designElements(
  expansion: Expansion,
  settings: Record<ElementPath, ElementSetting>,
): DesignElement[] {
  const { spec } = expansion;
  const found: DesignElement[] = [];
  const isCompared = (path: ElementPath) => {
    const element = spec.elements[path];
    return element !== undefined && typed(element) !== null;
  };
  const visit = (path: ElementPath) => {
    const element = spec.elements[path];
    const values = element && typed(element);
    if (!values) return;
    const { mark, selector } = settings[path] ?? {};
    const name = givenName(expansion, path);
    const allowed = mark && allowedMarks(element.type).includes(mark);
    found.push({
      path,
      ...values,
      mark: allowed ? mark : null,
      ...(selector && { selector }),
      ...(name !== undefined && { name }),
      children: element.children.filter(isCompared),
    });
    element.children.forEach(visit);
  };
  visit(spec.root);
  return found;
}

export type Scope = "compared" | "insideExcluded" | "insideDynamicList";

/** 비교 제외와 변하는 목록의 안쪽은 비교하지 않는다. */
export function scopes(elements: DesignElement[]): Map<ElementPath, Scope> {
  const found = new Map<ElementPath, Scope>();
  for (const { path, mark, children } of elements) {
    const own = found.get(path) ?? "compared";
    found.set(path, own);
    let inside = own;
    if (mark === "excluded") inside = "insideExcluded";
    if (mark === "dynamicList") inside = "insideDynamicList";
    for (const child of children) found.set(child, inside);
  }
  return found;
}

export function comparedElements(elements: DesignElement[]): DesignElement[] {
  const scope = scopes(elements);
  return elements.filter(({ path }) => scope.get(path) === "compared");
}
