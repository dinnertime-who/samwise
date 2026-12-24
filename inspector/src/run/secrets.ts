/*
 * 비밀번호가 결과와 이미지에 남지 않게 한다. 비밀번호는 페이지 안으로 넘기지 않는다. 페이지의
 * 글자를 밖으로 가져와 여기서 비교한다. 다른 출처의 스크립트가 비교하는 함수를 바꿔 놓을 수 있다.
 */
import { writeFile } from "node:fs/promises";
import type { ElementHandle, Frame, Page } from "playwright-core";

const HIDDEN = "••••";
const MASK = "data-samwise-mask";
export const MASK_COLOR = "#9ca3af";

const collapse = (text: string) => text.replace(/\s+/g, " ").trim();

/** 페이지 안에서 비밀번호를 넣은 입력창에 남기는 표시 */
type Filled = Element & { __samwiseSecret?: boolean };

interface Holding {
  value: string;
  /** 값이 있는 비밀번호 입력창 */
  password: boolean;
  filled: boolean;
}

function readHolding(element: Element): Holding {
  const field =
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement;
  const value = field
    ? element.value
    : [...element.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent)
        .join("");
  return {
    value,
    password:
      element instanceof HTMLInputElement &&
      element.type === "password" &&
      value !== "",
    filled: !!(element as Filled).__samwiseSecret && value !== "",
  };
}

/** 글자를 가질 수 있는 요소. 열린 그림자 영역 안도 본다. */
function candidates(): Element[] {
  const found: Element[] = [];
  const visit = (root: Document | ShadowRoot) => {
    for (const element of root.querySelectorAll("*")) {
      if (element.shadowRoot) visit(element.shadowRoot);
      const holds =
        element.matches(`input, textarea, select, [data-samwise-mask]`) ||
        [...element.childNodes].some(
          (node) =>
            node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
        );
      if (holds) found.push(element);
    }
  };
  visit(document);
  return found;
}

export class Secrets {
  readonly #values: string[];

  constructor(password: string | null) {
    const forms = password
      ? [
          password,
          collapse(password),
          encodeURIComponent(password),
          new URLSearchParams({ v: password }).toString().slice(2),
        ]
      : [];
    this.#values = [...new Set(forms.filter((form) => form !== ""))];
  }

  contains(text: string): boolean {
    const flat = collapse(text);
    return this.#values.some(
      (value) => text.includes(value) || flat.includes(value),
    );
  }

  redact(text: string): string {
    return this.#values.reduce(
      (result, value) => result.replaceAll(value, HIDDEN),
      text,
    );
  }

  /** 비밀번호를 넣기 전에 부른다. 뒤에 값이 바뀌어 보여도 가린다. */
  async remember(field: ElementHandle<Element>): Promise<void> {
    await field.evaluate((element) => {
      (element as Filled).__samwiseSecret = true;
    });
  }

  /** 값을 읽으면 안 되는 요소 */
  async holds(element: ElementHandle<Element>): Promise<boolean> {
    const { value, filled } = await element.evaluate(readHolding);
    return filled || this.contains(value);
  }

  /** 가릴 요소에 표시를 남기고, 그 자리들을 돌려준다. */
  async #mark(frame: Frame): Promise<string> {
    const found = await frame.evaluateHandle(candidates);
    try {
      const count = await found.evaluate((elements) => elements.length);
      const hidden: boolean[] = [];
      for (let index = 0; index < count; index += 1) {
        const element = await found.evaluateHandle(
          (elements, at) => elements[at] as Element,
          index,
        );
        const { value, password, filled } = await element.evaluate(readHolding);
        hidden.push(password || filled || this.contains(value));
        await element.dispose();
      }
      return await found.evaluate(
        (elements, { hidden, mask }) =>
          JSON.stringify(
            elements.flatMap((element, index) => {
              if (!hidden[index]) {
                element.removeAttribute(mask);
                return [];
              }
              element.setAttribute(mask, "");
              const { x, y, width, height } = element.getBoundingClientRect();
              return [[x + scrollX, y + scrollY, width, height]];
            }),
          ),
        { hidden, mask: MASK },
      );
    } finally {
      await found.dispose();
    }
  }

  async #markAll(page: Page): Promise<string> {
    const marks = [];
    for (const frame of page.frames()) marks.push(await this.#mark(frame));
    return marks.join();
  }

  /**
   * 문서 전체를 찍는다. 찍는 앞뒤로 가릴 자리가 같아야 저장한다. 계속 달라지면 저장하지
   * 않는다. 저장했으면 true.
   */
  async capture(page: Page, file: string, timeoutMs: number): Promise<boolean> {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const before = await this.#markAll(page);
      const image = await page.screenshot({
        fullPage: true,
        animations: "disabled",
        mask: page.frames().map((frame) => frame.locator(`[${MASK}]`)),
        maskColor: MASK_COLOR,
        timeout: timeoutMs,
      });
      if ((await this.#markAll(page)) === before) {
        await writeFile(file, image);
        return true;
      }
    }
    return false;
  }
}
