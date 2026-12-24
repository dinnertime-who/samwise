/* 화면 실패를 요소별로 묶고, 접어 둘 것을 가른다. */
import {
  type ComparedProperty,
  type DesignElement,
  elementNameParts,
  type ScreenFailure,
  type ScreenResult,
  type Unchecked,
  type ValueMismatch,
} from "../../../shared/inspection";
import type { ElementPath } from "../../../shared/ui-spec";
import { notFoundText, uncheckedText } from "./reasons.ts";
import { propertyLabel, type ValueLine, valueLines } from "./values.ts";

/** 요소의 자리만 말하는 값. 이것만 다르면 '위치만 다름'이다. */
const POSITION: ReadonlySet<ComparedProperty> = new Set(["x", "y", "offsetY"]);

export interface NamedElement {
  path: ElementPath;
  /** 바깥부터의 이름. 마지막이 그 요소다 */
  name: string[];
}

export interface ValueRow {
  property: ComparedProperty;
  label: string;
  /** 간격을 잰 상대 요소의 이름 */
  relativeTo?: string;
  design: ValueLine[];
  actual: ValueLine[];
}

export interface ElementDifference extends NamedElement {
  /** 찾지 못한 이유. 찾았으면 없다 */
  notFound?: string;
  rows: ValueRow[];
}

export interface ScreenDifferences {
  unstable: boolean;
  /** 실제 요소 하나를 함께 가리키는 설계 요소의 묶음 */
  shared: NamedElement[][];
  different: ElementDifference[];
  positionOnly: ElementDifference[];
  unchecked: (NamedElement & { reason: string })[];
  /** 다른 요소의 수. 위치만 다른 요소도 센다 */
  count: number;
}

function namer(elements: readonly DesignElement[]) {
  return (path: ElementPath): NamedElement => {
    const name = elementNameParts(elements, path);
    return { path, name: name.length > 0 ? name : [path] };
  };
}

const fullName = (element: NamedElement) => element.name.join(" / ");

function row(
  failure: ValueMismatch,
  name: (path: ElementPath) => NamedElement,
): ValueRow {
  const { property, relativeTo } = failure;
  return {
    property,
    label: propertyLabel(property),
    ...(relativeTo && { relativeTo: fullName(name(relativeTo)) }),
    design: valueLines(property, failure.design),
    actual: valueLines(property, failure.actual),
  };
}

function byElement(
  { elements, failures }: ScreenResult,
  name: (path: ElementPath) => NamedElement,
): ElementDifference[] {
  const found = new Map<ElementPath, ElementDifference>();
  const at = (path: ElementPath) => {
    const item = found.get(path) ?? { ...name(path), rows: [] };
    found.set(path, item);
    return item;
  };
  for (const failure of failures) {
    if (failure.kind === "valueMismatch") {
      at(failure.path).rows.push(row(failure, name));
    } else if (failure.kind === "elementNotFound") {
      const element = elements.find((item) => item.path === failure.path);
      at(failure.path).notFound = notFoundText(element, failure);
    }
  }
  // 설계의 문서 순서로 늘어놓는다.
  const order = new Map(
    elements.map((element, index) => [element.path, index]),
  );
  return [...found.values()].sort(
    (a, b) => (order.get(a.path) ?? 0) - (order.get(b.path) ?? 0),
  );
}

type SameElement = Extract<ScreenFailure, { kind: "sameElement" }>;

function isPositionOnly(
  item: ElementDifference,
  shared: ReadonlySet<ElementPath>,
): boolean {
  return (
    !(item.notFound || shared.has(item.path)) &&
    item.rows.every((value) => POSITION.has(value.property))
  );
}

export function screenDifferences(screen: ScreenResult): ScreenDifferences {
  const name = namer(screen.elements);
  const same = screen.failures.filter(
    (failure): failure is SameElement => failure.kind === "sameElement",
  );
  const sharedPaths = new Set(same.flatMap((failure) => failure.paths));
  const items = byElement(screen, name);
  return {
    unstable: screen.failures.some(({ kind }) => kind === "unstableScreen"),
    shared: same.map((failure) => failure.paths.map(name)),
    different: items.filter((item) => !isPositionOnly(item, sharedPaths)),
    positionOnly: items.filter((item) => isPositionOnly(item, sharedPaths)),
    unchecked: screen.unchecked.map(({ path, reason }: Unchecked) => ({
      ...name(path),
      reason: uncheckedText(reason),
    })),
    count: new Set([...items.map((item) => item.path), ...sharedPaths]).size,
  };
}
