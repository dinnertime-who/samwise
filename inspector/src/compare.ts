/* 읽은 값 두 묶음을 비교한다. 브라우저와 파일을 쓰지 않는다. */
import type {
  ComparedProperty,
  ComparedValues,
  DesignElement,
  Match,
  Measured,
  MeasuredElements,
  MeasuredText,
  ScreenComparison,
  ScreenFailure,
  Unchecked,
  ValueMismatch,
} from "../../src/shared/inspection/index.ts";
import type { ElementPath } from "../../src/shared/ui-spec/index.ts";
import { comparedElements, scopes } from "./design/elements.ts";
import { shownBoxes } from "./shown.ts";
import { type Anchor, anchors, containingLists } from "./vertical.ts";

export interface CompareRequest {
  elements: DesignElement[];
  matches: Match[];
  design: MeasuredElements;
  actual: MeasuredElements;
  unstable: boolean;
}

/** 위치와 크기가 이만큼까지 다른 것은 같다고 본다. */
const TOLERANCE = 1;

interface Pair {
  element: DesignElement;
  design: Measured;
  actual: Measured;
}

type Difference = <P extends ComparedProperty>(
  property: P,
  design: ComparedValues[P],
  actual: ComparedValues[P],
  relativeTo?: ElementPath,
) => void;

const APPROXIMATE: ReadonlySet<ComparedProperty> = new Set([
  "x",
  "y",
  "width",
  "height",
  "offsetY",
  "textX",
  "textY",
]);

function isSame(
  property: ComparedProperty,
  design: unknown,
  actual: unknown,
): boolean {
  if (APPROXIMATE.has(property)) {
    // 소수 둘째 자리까지 읽은 값의 오차는 넘긴다.
    return Math.abs(Number(design) - Number(actual)) <= TOLERANCE + 0.001;
  }
  return JSON.stringify(design) === JSON.stringify(actual);
}

function recorder(path: ElementPath, failures: ScreenFailure[]): Difference {
  return (property, design, actual, relativeTo) => {
    if (isSame(property, design, actual)) return;
    failures.push({
      kind: "valueMismatch",
      path,
      property,
      design,
      actual,
      ...(relativeTo && { relativeTo }),
    } as ValueMismatch);
  };
}

interface Layout {
  anchors: Map<ElementPath, Anchor | null>;
  /** 변하는 목록을 담아 높이를 비교하지 않는 컨테이너 */
  holdsList: ReadonlySet<ElementPath>;
}

function compareGeometry(
  differ: Difference,
  pair: Pair,
  { anchors, holdsList }: Layout,
): void {
  const { element } = pair;
  const shown = shownBoxes(element, pair);
  if (!shown) return;
  const { design, actual } = shown;
  differ("x", design.x, actual.x);
  differ("width", design.width, actual.width);
  const anchor = anchors.get(element.path);
  if (anchor === undefined) {
    differ("y", design.y, actual.y);
  } else if (anchor) {
    differ(
      "offsetY",
      design.y - anchor.design,
      actual.y - anchor.actual,
      anchor.path,
    );
  }
  if (element.mark !== "dynamicList" && !holdsList.has(element.path)) {
    differ("height", design.height, actual.height);
  }
}

const content = (text: MeasuredText) => (text.entered ? null : text.content);

/** 그려진 글자의 위치, 잘림, 글꼴. 비밀번호를 다루는 입력창의 값에는 비교하지 않는다. */
function compareDrawnText(differ: Difference, pair: Pair): void {
  const { element, design, actual } = pair;
  if (!(design.text && actual.text)) return;
  if (design.text.entered || actual.text.entered) return;
  const wanted = design.text;
  const found = actual.text;
  if (element.mark === "dynamicText") {
    // 실제 글자는 설계보다 길 수 있으므로 실제에서만 잘리는 것을 본다.
    if (found.truncated && !wanted.truncated) {
      differ("truncated", false, true);
    }
  } else {
    differ("truncated", wanted.truncated, found.truncated);
  }
  if (!(wanted.box && found.box)) return;
  differ("fonts", wanted.fonts, found.fonts);
  // 글자가 그려진 자리를 요소의 자리로 본 것은 위에서 비교했다.
  if (shownBoxes(element, pair)?.byText) return;
  // 요소의 위치는 따로 비교하므로 글자는 요소 안에서의 위치를 본다.
  differ("textX", wanted.box.x - design.box.x, found.box.x - actual.box.x);
  differ("textY", wanted.box.y - design.box.y, found.box.y - actual.box.y);
}

const TEXT_STYLE = [
  "color",
  "fontSize",
  "fontWeight",
  "letterSpacing",
  "underline",
] as const;

function compareText(differ: Difference, pair: Pair): void {
  const { element, design, actual } = pair;
  if (!design.text) return;
  if (!actual.text) {
    differ("content", content(design.text), null);
    return;
  }
  // 값도 안내 글자도 없으면 보이는 글자가 없어 모양을 비교할 것이 없다.
  if (content(design.text) === "" && content(actual.text) === "") return;
  // 값이 없는 입력창의 안내 글자는 변하는 글자가 아니다.
  const hint = !actual.text.entered && actual.text.isValue === false;
  if (element.mark !== "dynamicText" || hint) {
    differ("content", content(design.text), content(actual.text));
  }
  for (const property of TEXT_STYLE) {
    differ(property, design.text[property], actual.text[property]);
  }
  compareDrawnText(differ, pair);
}

/** 흰 바탕 위의 흰 배경과 배경 없음처럼, 값이 달라도 눈에 같은 색인지 */
function looksSameBehind(design: Measured, actual: Measured): boolean {
  return (
    design.shownBackground !== null &&
    isSame("background", design.shownBackground, actual.shownBackground)
  );
}

function compareLooks(differ: Difference, pair: Pair): void {
  const { element, design, actual } = pair;
  if (element.type !== "Text") {
    if (!looksSameBehind(design, actual)) {
      differ("background", design.background, actual.background);
    }
    differ("borders", design.borders, actual.borders);
    differ("radius", design.radius, actual.radius);
    differ("shadows", design.shadows, actual.shadows);
  }
  differ("opacity", design.opacity, actual.opacity);
  differ("filters", design.filters, actual.filters);
  differ("transforms", design.transforms, actual.transforms);
  differ("pseudoElement", design.pseudoElement, actual.pseudoElement);
  if (design.covered !== null && actual.covered !== null) {
    differ("covered", design.covered, actual.covered);
  }
}

function comparePair(
  pair: Pair,
  layout: Layout,
  failures: ScreenFailure[],
): void {
  const differ = recorder(pair.element.path, failures);
  compareGeometry(differ, pair, layout);
  if (pair.element.mark !== null && pair.element.mark !== "dynamicText") return;
  compareText(differ, pair);
  compareLooks(differ, pair);
}

/** 선택자 없이 찾지 못한 컨테이너와 비교 제외 요소는 실패가 아니다. */
function missing(
  element: DesignElement,
  match: Extract<Match, { status: "notFound" }>,
  result: ScreenComparison,
): void {
  const optional =
    element.mark === "excluded" ||
    (element.type === "Container" && element.mark !== "dynamicList");
  if (optional && !element.selector) {
    result.unchecked.push({ path: element.path, reason: "noWayToFind" });
    return;
  }
  const { path, reason, count } = match;
  result.failures.push({ kind: "elementNotFound", path, reason, count });
}

function sameElements(matches: Match[]): ScreenFailure[] {
  const targets = new Map<number, ElementPath[]>();
  for (const match of matches) {
    if (match.status !== "found") continue;
    targets.set(match.target, [
      ...(targets.get(match.target) ?? []),
      match.path,
    ]);
  }
  return [...targets.values()]
    .filter((paths) => paths.length > 1)
    .map((paths) => ({ kind: "sameElement", paths }));
}

function skipped(elements: DesignElement[]): Unchecked[] {
  return [...scopes(elements)].flatMap(([path, scope]) =>
    scope === "compared" ? [] : [{ path, reason: scope }],
  );
}

export function compare({
  elements,
  matches,
  design,
  actual,
  unstable,
}: CompareRequest): ScreenComparison {
  const compared = comparedElements(elements);
  const paths = new Set(compared.map((element) => element.path));
  const own = matches.filter((match) => paths.has(match.path));
  const byPath = new Map(own.map((match) => [match.path, match]));
  const result: ScreenComparison = {
    failures: unstable ? [{ kind: "unstableScreen" }] : [],
    unchecked: skipped(elements),
  };

  const pairs: Pair[] = [];
  for (const element of compared) {
    const match = byPath.get(element.path);
    if (match?.status === "notFound") missing(element, match, result);
    const wanted = design[element.path];
    const found = actual[element.path];
    if (match?.status === "found" && wanted && found) {
      pairs.push({ element, design: wanted, actual: found });
    }
  }
  result.failures.push(...sameElements(own));

  const layout: Layout = {
    anchors: anchors(compared, pairs),
    holdsList: containingLists(compared),
  };
  for (const pair of pairs) comparePair(pair, layout, result.failures);
  return result;
}
