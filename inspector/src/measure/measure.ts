import type { ElementHandle, Page } from "playwright-core";
import type {
  DesignElement,
  Measured,
} from "../../../src/shared/inspection/index.ts";
import { readDrawn } from "./cdp.ts";
import { toMeasured } from "./normalize.ts";
import { installKit } from "./page/kit.ts";
import { readLooks } from "./page/looks.ts";
import { readTexts } from "./page/text.ts";
import type { RawLooks, RawTextReading } from "./raw.ts";

export interface MeasureTarget {
  element: DesignElement;
  handle: ElementHandle<Element>;
  /** 이번 검수에서 계정 비밀번호를 넣은 입력창처럼, 값을 읽으면 안 되는 곳 */
  secret?: boolean;
}

/** 설계의 종류가 비밀번호인 입력창은 실제의 종류와 상관없이 값을 읽지 않는다. */
const isSecret = ({ element, secret }: MeasureTarget) =>
  !!secret || (element.type === "Input" && element.inputType === "password");

/** 설계와 실제를 같은 방법으로 읽는다. 결과는 `targets`와 같은 순서다. */
export async function measure(
  page: Page,
  targets: MeasureTarget[],
): Promise<Measured[]> {
  // 손잡이는 페이지 안에서 요소가 된다.
  const elements = targets.map((target) => target.handle);
  const texts = targets.map((target) => ({
    element: target.handle,
    type: target.element.type,
    secret: isSecret(target),
  }));
  await page.evaluate(installKit);
  const looks = await page.evaluate(
    readLooks as (input: unknown) => RawLooks[],
    elements,
  );
  const read = await page.evaluate(
    readTexts as (input: unknown) => RawTextReading[],
    texts,
  );
  const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
  const count = read.reduce((sum, text) => sum + text.probes.length, 0);
  const session = await page.context().newCDPSession(page);
  try {
    const drawn = await readDrawn(session, count);
    const screen = { drawn, scroll };
    return looks.map((raw, index) =>
      toMeasured({ ...raw, ...(read[index] as RawTextReading) }, screen),
    );
  } finally {
    await session.detach();
    await page.evaluate(() => {
      delete window.__samwiseProbe;
      delete window.__samwiseKit;
    });
  }
}
