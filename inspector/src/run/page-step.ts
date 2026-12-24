/* 지금 화면에서 기대 결과를 보고, 행동 하나를 실행한다. */
import type { ElementHandle, Page } from "playwright-core";
import type {
  DesignElement,
  DisplayExpectation,
} from "../../../src/shared/inspection/index.ts";
import type {
  Action,
  ElementPath,
  Expectation,
  Id,
} from "../../../src/shared/ui-spec/index.ts";
import { type Matched, matchElements } from "../match.ts";
import type { FlowStep } from "../plan.ts";
import type { Secrets } from "./secrets.ts";
import { Stop } from "./stop.ts";
import type { Watch } from "./watch.ts";

export const INTERVAL = 100;
/** 누를 수 있는지 보는 한 번의 시간 */
const TRIAL_MS = 500;
const ACTION_MS = 2_000;

export interface Screenful {
  page: Page;
  watch: Watch;
  secrets: Secrets;
  /** 기다림. 취소하면 거절한다 */
  sleep(ms: number): Promise<void>;
}

async function match(
  page: Page,
  pageId: Id,
  elements: DesignElement[],
  path: ElementPath,
): Promise<Matched | undefined> {
  const wanted = elements.filter((element) => element.path === path);
  const [found] = await matchElements(page, { pageId, elements: wanted });
  return found;
}

const normalized = (text: string) => text.replace(/\s+/g, " ").trim();

/** 비밀번호 입력창의 값은 읽지 않는다. */
function shownText(element: Element): string {
  if (element instanceof HTMLInputElement) {
    return element.type === "password" ? "" : element.value;
  }
  if (element instanceof HTMLTextAreaElement) return element.value;
  // 화면에 보이는 글자다. textContent는 숨긴 글자도 담는다.
  // biome-ignore lint/performance/useDomNodeTextContent: 보이는 글자를 읽는다
  return (element as HTMLElement).innerText ?? element.textContent ?? "";
}

/** `/users/:id`의 `:id`는 아무 값이나 맞는다. `?` 뒤와 끝의 `/`는 보지 않는다. */
export function isAt(url: string, base: string, path: string): boolean {
  const segments = (address: string) =>
    new URL(address).pathname.replace(/\/+$/, "").split("/");
  const actual = URL.canParse(url) ? new URL(url) : null;
  if (!actual || actual.origin !== new URL(base).origin) return false;
  const wanted = segments(joinPath(base, path));
  const found = segments(url);
  return (
    wanted.length === found.length &&
    wanted.every((part, index) =>
      part.startsWith(":") ? found[index] !== "" : part === found[index],
    )
  );
}

/** 페이지의 URL 경로는 검수 주소의 앞부분 경로 뒤에 잇는다. */
export function joinPath(base: string, path: string): string {
  return new URL(`${base}/${path.replace(/^\/+/, "")}`).href;
}

async function isMet(
  { page }: Screenful,
  base: string,
  step: FlowStep,
  expectation: Expectation,
): Promise<boolean> {
  if (expectation.type === "path") {
    return isAt(page.url(), base, expectation.path);
  }
  const path = expectation.target as ElementPath;
  const found = await match(page, step.pageId, step.elements, path);
  if (found?.status !== "found") return false;
  if (expectation.type === "visible") return true;
  const text = await found.handle.evaluate(shownText);
  return normalized(text).includes(normalized(expectation.text));
}

/** 도착할 단계의 기대 결과. 맨 앞은 언제나 보는 페이지의 URL 경로다. */
export function expectationsOf(step: FlowStep): Expectation[] {
  return [{ type: "path", path: step.path }, ...step.expectations];
}

/** `expectationsOf`를 화면에 보여줄 모양으로. 순서가 같다. */
export function shownExpectations(step: FlowStep): DisplayExpectation[] {
  return [{ type: "path", path: step.path }, ...step.display.expectations];
}

/** 지금 화면에서 기대 결과마다 맞는지. 기다리지 않는다. */
export async function checkStep(
  screen: Screenful,
  base: string,
  step: FlowStep,
): Promise<boolean[]> {
  const met: boolean[] = [];
  for (const expectation of expectationsOf(step)) {
    // 이동하는 중에는 읽지 못할 수 있다. 다음에 다시 본다.
    met.push(await isMet(screen, base, step, expectation).catch(() => false));
  }
  return met;
}

export interface ActionRequest {
  step: FlowStep;
  action: Action;
  accountName: string | null;
  password: string | null;
  /** 비밀번호를 입력해도 되는 출처 */
  passwordOrigin: string;
  timeoutMs: number;
}

/** 눌렀거나 입력했으면 null. 다시 해 볼 만한 이유면 그것을 돌려준다. */
async function attempt(
  screen: Screenful,
  handle: ElementHandle<Element>,
  request: ActionRequest,
): Promise<Stop | null> {
  const { action } = request;
  const path = action.target as ElementPath;
  const origin = await handle.evaluate(
    (element) => element.ownerDocument.location.origin,
  );
  screen.watch.checkOrigin(origin);
  if (action.type === "click") {
    try {
      await handle.click({ trial: true, timeout: TRIAL_MS });
    } catch {
      return new Stop({ kind: "notActionable", path });
    }
    // 누른 뒤에 실패하면 다시 누르지 않는다.
    await handle.click({ timeout: ACTION_MS }).catch(() => {
      screen.watch.check();
      throw new Stop({ kind: "actionFailed", path });
    });
    return null;
  }
  let text = request.accountName ?? "";
  if (action.value?.type === "text") text = action.value.text;
  if (action.value?.type === "accountPassword") {
    const isPassword = await handle.evaluate(
      (element) =>
        element instanceof HTMLInputElement && element.type === "password",
    );
    if (!isPassword) throw new Stop({ kind: "notPasswordInput", path });
    if (origin !== request.passwordOrigin) {
      throw new Stop({
        kind: "otherOrigin",
        url: screen.watch.address(origin),
      });
    }
    if (request.password === null) throw new Error("비밀번호가 없습니다");
    text = request.password;
    await screen.secrets.remember(handle);
  }
  try {
    await handle.fill(text, { timeout: TRIAL_MS });
    return null;
  } catch {
    // Playwright의 오류 문구에는 입력한 값이 들어 있으므로 옮기지 않는다.
    return new Stop({ kind: "notActionable", path });
  }
}

/** 대상을 찾아 누를 수 있을 때까지 기다려 행동한다. */
export async function perform(
  screen: Screenful,
  request: ActionRequest,
): Promise<void> {
  const { step, action, timeoutMs } = request;
  const path = action.target as ElementPath;
  const deadline = performance.now() + timeoutMs;
  while (true) {
    screen.watch.check();
    let failure: Stop;
    try {
      const found = await match(screen.page, step.pageId, step.elements, path);
      if (found?.status === "found") {
        const retry = await attempt(screen, found.handle, request);
        if (!retry) return;
        failure = retry;
      } else {
        const { reason = "none", count = 0 } = found ?? {};
        failure = new Stop({ kind: "targetNotFound", path, reason, count });
      }
    } catch (error) {
      if (error instanceof Stop) throw error;
      // 이동하는 중에는 읽지 못할 수 있다.
      failure = new Stop({ kind: "actionFailed", path });
    }
    if (performance.now() >= deadline) throw failure;
    await screen.sleep(INTERVAL);
  }
}
