/* 비밀번호가 새지 않는 것과, 실제에서 읽은 값을 설계에 채우는 것 */
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inspectScreen } from "../src/screen.ts";
import {
  type Design,
  design,
  element,
  elementsOf,
  launch,
  openHtml,
  openPage,
  PAGE_ID,
  serveDesign,
} from "./support.ts";

const CANARY = "canary-pw-7f3a";

let browser: Browser;

beforeAll(async () => {
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
});

/** 검수기가 브라우저에서 받은 CDP 응답을 모두 모은다. */
function recordCdp(page: Page): unknown[] {
  const received: unknown[] = [];
  const context = page.context();
  const open = context.newCDPSession.bind(context);
  context.newCDPSession = async (target) => {
    const session = await open(target);
    const send = session.send.bind(session);
    session.send = (async (...args: Parameters<typeof send>) => {
      const response = await send(...args);
      received.push(response);
      return response;
    }) as typeof send;
    return session;
  };
  return received;
}

async function inspect(
  drawn: Design,
  html: string,
  passwordSelectors: string[] = [],
) {
  const actual = await openPage(browser);
  const designPage = await openPage(browser);
  const server = await serveDesign(drawn);
  try {
    await designPage.goto(server.url);
    await openHtml(actual, html);
    const cdp = [recordCdp(actual), recordCdp(designPage)];
    const result = await inspectScreen({
      actual,
      design: designPage,
      pageId: PAGE_ID,
      elements: elementsOf(drawn),
      // 이번 검수에서 비밀번호를 넣은 입력창 구실
      secrets: {
        holds: (handle) =>
          handle.evaluate(
            (element, selectors) =>
              selectors.some((selector) => element.matches(selector)),
            passwordSelectors,
          ),
        contains: () => false,
      },
      timeoutMs: 1500,
      stableMs: 200,
    });
    const designValues = await designPage
      .locator("input")
      .evaluateAll((inputs) =>
        inputs.map((input) => (input as HTMLInputElement).value),
      );
    return { result, cdp, designValues };
  } finally {
    await server.close();
  }
}

const field = (label: string, inputType: "text" | "password" = "text") =>
  element("Input", { label, inputType, width: { mode: "fixed", value: 200 } });

describe("비밀번호", () => {
  it("읽거나 넘기거나 기록하지 않고 '입력됨'으로만 다룬다", async () => {
    const drawn = design({
      root: element("Container", {}, ["typed", "filled", "revealed"]),
      // 실제 종류가 비밀번호인 곳
      typed: field("첫째"),
      // 검수기가 계정 비밀번호를 넣은 곳
      filled: field("둘째"),
      // 설계의 종류가 비밀번호인 곳. 실제는 '비밀번호 보기'를 누른 상태다
      revealed: field("셋째", "password"),
    });
    const input = (label: string, type: string) =>
      `<input aria-label="${label}" type="${type}" value="${CANARY}">`;
    const { result, cdp, designValues } = await inspect(
      drawn,
      `<head><style>input { color: #111111 }</style></head><body>${input("첫째", "password")}${input("둘째", "text")}${input("셋째", "text")}</body>`,
      ['[aria-label="둘째"]'],
    );

    for (const path of ["typed", "filled", "revealed"]) {
      expect(result.actual[path]?.text).toMatchObject({ entered: true });
      expect(result.design[path]?.text).toMatchObject({ entered: true });
    }
    expect(cdp.flat().length).toBeGreaterThan(0);
    expect(JSON.stringify([result, cdp, designValues])).not.toContain(CANARY);
    const contents = result.failures.filter(
      (failure) =>
        failure.kind === "valueMismatch" &&
        ["content", "color", "fonts", "textX"].includes(failure.property),
    );
    expect(contents).toEqual([]);
  });
});

describe("변하는 값", () => {
  it("실제에서 읽은 글자를 설계에 채우고 목록은 시작 위치와 너비만 본다", async () => {
    const row = element("Text", {
      text: "항목",
      width: { mode: "fill" },
    });
    const drawn = design(
      {
        root: element("Container", { gap: 8 }, [
          "name",
          "query",
          "list",
          "end",
        ]),
        name: element("Text", { text: "홍길동" }),
        query: field("검색"),
        list: element("Container", { gap: 0 }, ["row"]),
        row,
        end: element("Text", { text: "끝" }),
      },
      {
        name: { mark: "dynamicText", selector: "#name" },
        query: { mark: "dynamicText" },
        list: { mark: "dynamicList", selector: "#list" },
      },
    );
    const { result, designValues } = await inspect(
      drawn,
      `<head><style>
        body { margin: 0; font: 14px/21px Arial; color: #111111 }
        main { display: flex; flex-direction: column; align-items: flex-start; gap: 8px }
        input { box-sizing: border-box; appearance: none; margin: 0; width: 200px; height: 39px;
          padding: 8px 12px; border: 1px solid #d4d4d8; border-radius: 6px; font: 14px Arial; color: inherit; background: transparent }
        ul { margin: 0; padding: 0; list-style: none; align-self: stretch }
      </style></head><body><main>
        <div id="name">Alexandra Kim</div>
        <input aria-label="검색" value="report 2026">
        <ul id="list"><li>a</li><li>b</li><li>c</li><li>d</li></ul>
        <div>끝</div>
      </main></body>`,
    );
    expect(result.failures).toEqual([]);
    expect(result.design.name?.text).toMatchObject({
      content: "Alexandra Kim",
    });
    expect(designValues).toEqual(["report 2026"]);
  });
});
