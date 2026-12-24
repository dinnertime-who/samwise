import type { ElementHandle, Page } from "playwright-core";
import type {
  DesignElement,
  DesignFill,
  DesignRequest,
  Match,
  MeasuredElements,
  ScreenComparison,
} from "../../src/shared/inspection/index.ts";
import type { ElementPath } from "../../src/shared/ui-spec/index.ts";
import { compare } from "./compare.ts";
import { comparedElements } from "./design/elements.ts";
import { designHandle, showDesign } from "./design/page.ts";
import type { Matched } from "./match.ts";
import { type MeasureTarget, measure } from "./measure/measure.ts";
import { type ReadyRequest, waitForReady } from "./ready.ts";

export interface ScreenRequest extends ReadyRequest {
  /** 검수 중인 실제 페이지 */
  actual: Page;
  /** 설계 페이지의 주소를 연 페이지. 실제 페이지와 배율이 같아야 한다 */
  design: Page;
  /** 읽으면 안 되는 값. 그런 요소의 글자는 '입력됨'이 된다 */
  secrets?: {
    holds(element: ElementHandle<Element>): Promise<boolean>;
    contains(text: string): boolean;
  };
  /** 실제 화면을 읽을 준비가 끝났을 때 */
  onReady?(): void;
}

export interface Screen extends ScreenComparison {
  matches: Match[];
  design: MeasuredElements;
  actual: MeasuredElements;
}

async function read(
  page: Page,
  targets: MeasureTarget[],
): Promise<MeasuredElements> {
  const measured = await measure(page, targets);
  return Object.fromEntries(
    targets.map((target, index) => [target.element.path, measured[index]]),
  ) as MeasuredElements;
}

async function actualTargets(
  matches: Matched[],
  { elements, secrets }: ScreenRequest,
): Promise<MeasureTarget[]> {
  const byPath = new Map(elements.map((element) => [element.path, element]));
  const targets: MeasureTarget[] = [];
  for (const match of matches) {
    const element = byPath.get(match.path);
    if (match.status !== "found" || !element) continue;
    const { handle } = match;
    const secret = await secrets?.holds(handle);
    targets.push({ element, handle, secret });
  }
  return targets;
}

/** 비밀번호를 그대로 보이는 글자는 '입력됨'으로 바꾼다. 설계에도 채우지 않는다. */
function withoutSecrets(
  values: MeasuredElements,
  secrets: ScreenRequest["secrets"],
): MeasuredElements {
  for (const measured of Object.values(values)) {
    const { text } = measured;
    if (!text || text.entered || !secrets?.contains(text.content)) continue;
    const { color, fontSize, fontWeight, letterSpacing, underline } = text;
    const style = { color, fontSize, fontWeight, letterSpacing, underline };
    measured.text = { ...style, entered: true };
  }
  return values;
}

/** 실제에서 읽은 글자를 설계에 채울 값으로 바꾼다. */
export function designFills(
  elements: DesignElement[],
  actual: MeasuredElements,
): DesignRequest["fills"] {
  const fills: Record<ElementPath, DesignFill> = {};
  for (const { path, type, mark } of elements) {
    const text = actual[path]?.text;
    if (!text) continue;
    if (text.entered) {
      fills[path] = { type: "inputEntered" };
    } else if (mark === "dynamicText" && type !== "Input") {
      fills[path] = { type: "text", text: text.content };
    } else if (mark === "dynamicText" && text.isValue) {
      fills[path] = { type: "inputValue", value: text.content };
    }
  }
  return fills;
}

async function readDesign(
  { actual, design, pageId, elements }: ScreenRequest,
  fills: DesignRequest["fills"],
): Promise<MeasuredElements> {
  const lang = await actual.evaluate(() => document.documentElement.lang);
  await showDesign(design, { pageId, lang, fills });
  const targets: MeasureTarget[] = [];
  for (const element of comparedElements(elements)) {
    const handle = await designHandle(design, element.path);
    const secret = fills[element.path]?.type === "inputEntered";
    targets.push({ element, handle, secret });
  }
  return read(design, targets);
}

/**
 * 도착한 화면 하나를 검수한다. 값을 읽을 준비를 기다려 실제를 읽고, 같은 크기의 설계를
 * 그려 읽은 뒤 비교한다. 끝난 뒤의 `actual`은 읽은 때의 화면 그대로다.
 */
export async function inspectScreen(request: ScreenRequest): Promise<Screen> {
  const { actual, design, pageId, elements, timeoutMs, stableMs } = request;
  const viewport = actual.viewportSize();
  if (viewport) await design.setViewportSize(viewport);
  const ready = await waitForReady(actual, {
    pageId,
    elements: comparedElements(elements),
    timeoutMs,
    stableMs,
  });
  request.onReady?.();
  const targets = await actualTargets(ready.matches, request);
  const found = withoutSecrets(await read(actual, targets), request.secrets);
  const wanted = await readDesign(request, designFills(elements, found));
  const matches: Match[] = ready.matches.map((match) => {
    if (match.status !== "found") return match;
    const { handle: _, ...rest } = match;
    return rest;
  });
  const comparison = compare({
    elements,
    matches,
    design: wanted,
    actual: found,
    unstable: ready.unstable,
  });
  return { ...comparison, matches, design: wanted, actual: found };
}
