import type { Page } from "playwright-core";
import type { DesignElement } from "../../src/shared/inspection/index.ts";
import { type Matched, type MatchRequest, matchElements } from "./match.ts";

export interface ReadyRequest extends MatchRequest {
  timeoutMs?: number;
  /** 위치와 크기가 이만큼 그대로여야 한다 */
  stableMs?: number;
}

export interface Ready {
  matches: Matched[];
  /** 제한 시간까지 움직임이 멈추지 않았거나 글꼴과 이미지를 다 받지 못했다 */
  unstable: boolean;
}

const INTERVAL = 100;

/** 입력창의 초점을 풀고 마우스를 화면 밖으로 옮긴다. 설계처럼 문서의 맨 위에서 읽는다. */
async function settleInput(page: Page): Promise<void> {
  await page.evaluate(() => {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement;
    }
    if (active instanceof HTMLElement) active.blur();
    scrollTo({ left: 0, top: 0, behavior: "instant" });
  });
  await page.mouse.move(-1, -1);
}

/** 화면 밖의 늦게 받는 이미지는 스크롤하기 전에는 받지 않으므로 기다리지 않는다. */
function assetsLoaded(page: Page): Promise<boolean> {
  return page.evaluate(
    () =>
      document.fonts.status === "loaded" &&
      [...document.images].every(
        (image) =>
          image.complete ||
          (image.loading === "lazy" &&
            image.getBoundingClientRect().top > innerHeight),
      ),
  );
}

async function positions(page: Page, matches: Matched[]): Promise<string> {
  const handles = matches.flatMap((match) =>
    match.status === "found" ? [match.handle] : [],
  );
  const boxes = await page.evaluate(
    (elements) =>
      elements.map((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [x + scrollX, y + scrollY, width, height];
      }),
    handles,
  );
  const found = matches.map((match) => match.status);
  return JSON.stringify([found, boxes]);
}

/**
 * 선택자가 없는 컨테이너는 찾을 방법이 없을 수 있어 기다리지 않는다. 변하는 목록은
 * `data-samwise-id`와 함께 늦게 그려질 수 있으므로 기다린다.
 */
function awaited(elements: DesignElement[]): (match: Matched) => boolean {
  const optional = new Set(
    elements
      .filter((el) => el.type === "Container" && el.mark !== "dynamicList")
      .map((el) => el.path),
  );
  return (match) =>
    match.status === "notFound" &&
    !(match.reason === "noMethod" && optional.has(match.path));
}

/**
 * 값을 읽어도 될 때까지 기다리고, 그때 찾은 요소를 돌려준다. 제한 시간이 지나면 그 시점의
 * 것을 돌려준다.
 */
export async function waitForReady(
  page: Page,
  { timeoutMs = 10_000, stableMs = 500, ...request }: ReadyRequest,
): Promise<Ready> {
  await settleInput(page);
  const missing = awaited(request.elements);
  const start = performance.now();
  let last = "";
  let since = start;
  while (true) {
    const matches = await matchElements(page, request);
    const loaded = await assetsLoaded(page);
    const now = await positions(page, matches);
    const time = performance.now();
    if (now !== last) {
      last = now;
      since = time;
    }
    const stable = loaded && time - since >= stableMs;
    const timedOut = time - start >= timeoutMs;
    if (timedOut || (stable && !matches.some(missing))) {
      return { matches, unstable: !stable };
    }
    await page.waitForTimeout(INTERVAL);
  }
}
