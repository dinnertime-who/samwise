import type { ElementHandle, Locator, Page } from "playwright-core";
import type {
  DesignElement,
  Match,
} from "../../src/shared/inspection/index.ts";
import type { Id } from "../../src/shared/ui-spec/index.ts";

type FoundMatch = Extract<Match, { status: "found" }>;
type MissingMatch = Extract<Match, { status: "notFound" }>;

/** `Match`에 찾은 실제 요소를 더한 것 */
export type Matched =
  (FoundMatch & { handle: ElementHandle<Element> }) | MissingMatch;

export interface MatchRequest {
  pageId: Id;
  elements: DesignElement[];
}

/** 버튼으로 보이는 것. 그 글자는 텍스트 요소로 찾지 않는다 */
const BUTTONS =
  "button, [role=button], input[type=button], input[type=submit], input[type=reset]";
const FIELDS = "input, textarea, select, [contenteditable]";

/** 화면에 그려진 것만 센다. 숨긴 사본은 사용자가 보는 요소가 아니다. */
async function visible(locator: Locator): Promise<ElementHandle<Element>[]> {
  const handles = await locator.filter({ visible: true }).elementHandles();
  return handles as ElementHandle<Element>[];
}

const LINKS = "a[href], [role=link]";

/** `selector`가 가리키는 요소 안에 있지 않은 것 */
async function outside(handles: ElementHandle<Element>[], selector: string) {
  const inside = await Promise.all(
    handles.map((handle) =>
      handle.evaluate((el, within) => !!el.closest(within), selector),
    ),
  );
  return handles.filter((_, index) => !inside[index]);
}

/**
 * 버튼 안의 글자는 텍스트가 아니다. 여럿일 때 링크 밖의 것이 하나면 그것이 텍스트다.
 * 링크 안에만 있으면 링크 안의 것을 쓴다.
 */
async function textCandidates(handles: ElementHandle<Element>[]) {
  const texts = await outside(handles, BUTTONS);
  if (texts.length < 2) return texts;
  const plain = await outside(texts, LINKS);
  return plain.length === 1 ? plain : texts;
}

type Search = () => Promise<ElementHandle<Element>[]>;

/** 종류와 글자로 찾는 방법. 쓰지 않는 요소면 null이다. */
function kindAndText(page: Page, element: DesignElement): Search | null {
  if (element.type === "Container") return null;
  const exact = { exact: true };
  if (element.type === "Input") {
    if (!element.label.trim()) return null;
    const fields = page.getByLabel(element.label, exact);
    return () => visible(fields.and(page.locator(FIELDS)));
  }
  if (element.mark === "dynamicText" || !element.text.trim()) return null;
  if (element.type === "Button") {
    const named = { name: element.text, exact: true };
    const buttons = page.getByRole("button", named);
    return () => visible(buttons.or(page.getByRole("link", named)));
  }
  const text = page.getByText(element.text, exact);
  return async () => textCandidates(await visible(text));
}

interface Candidates {
  by: FoundMatch["by"] | null;
  handles: ElementHandle<Element>[];
}

async function candidates(
  page: Page,
  pageId: Id,
  element: DesignElement,
): Promise<Candidates> {
  if (element.selector) {
    // 선택자를 지정하면 그것만 쓴다. 문법이 틀린 선택자는 아무것도 가리키지 않는다.
    const handles = await visible(page.locator(element.selector)).catch(
      () => [],
    );
    return { by: "selector", handles };
  }
  const id = `${pageId}/${element.path}`;
  const marked = await visible(page.locator(`[data-samwise-id="${id}"]`));
  if (marked.length > 0) return { by: "samwiseId", handles: marked };
  const search = kindAndText(page, element);
  if (!search) return { by: null, handles: [] };
  return { by: "kindAndText", handles: await search() };
}

function toMatched(
  { path }: DesignElement,
  { by, handles }: Candidates,
): Matched {
  const [handle] = handles;
  const count = handles.length;
  if (by && handle && count === 1) {
    return { path, status: "found", by, target: 0, handle };
  }
  let reason: MissingMatch["reason"] = count === 0 ? "none" : "multiple";
  if (!by) reason = "noMethod";
  return { path, status: "notFound", reason, count };
}

/** 같은 실제 요소를 가리키는 것끼리 같은 번호를 준다. */
async function numberTargets(page: Page, matches: Matched[]): Promise<void> {
  const found = matches.filter((match) => match.status === "found");
  const targets = await page.evaluate(
    (handles) => handles.map((el) => handles.indexOf(el)),
    found.map(({ handle }) => handle),
  );
  found.forEach((match, index) => {
    match.target = targets[index] ?? index;
  });
}

/**
 * 지금 화면에서 설계 요소마다 실제 요소를 찾는다. 기다리지 않는다.
 * 찾지 못한 것을 어떤 실패로 볼지는 부르는 쪽이 정한다.
 */
export async function matchElements(
  page: Page,
  { pageId, elements }: MatchRequest,
): Promise<Matched[]> {
  const matches: Matched[] = [];
  for (const element of elements) {
    const found = await candidates(page, pageId, element);
    matches.push(toMatched(element, found));
  }
  await numberTargets(page, matches);
  return matches;
}
