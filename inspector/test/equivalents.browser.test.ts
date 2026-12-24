/* 눈에 같은 화면은 만드는 방법이 달라도 통과하고, 눈에 다른 화면은 실패한다. */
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

let browser: Browser;
let actual: Page;
let designPage: Page;

beforeAll(async () => {
  browser = await launch();
  actual = await openPage(browser);
  designPage = await openPage(browser);
});

afterAll(async () => {
  await browser?.close();
});

const single = (node: ReturnType<typeof element>) =>
  design({ root: element("Container", {}, ["a"]), a: node });

/** 화면에서 다른 것의 이름. 같으면 비어 있다 */
async function differences(
  drawn: Design,
  html: string,
  lang = "ko",
): Promise<string[]> {
  const server = await serveDesign(drawn);
  try {
    await designPage.goto(server.url);
    await openHtml(actual, html, lang);
    const { failures } = await inspectScreen({
      actual,
      design: designPage,
      pageId: PAGE_ID,
      elements: elementsOf(drawn),
      timeoutMs: 800,
      stableMs: 100,
    });
    return failures.map((failure) =>
      failure.kind === "valueMismatch" ? failure.property : failure.kind,
    );
  } finally {
    await server.close();
  }
}

const page = (body: string, css = "") => `<head><style>
  body { margin: 0; font: 14px/21px Arial; color: #111111 }
  main { display: flex; flex-direction: column; align-items: flex-start }
  h1 { margin: 0; font: 400 14px/21px Arial }
  button { border: 0; padding: 0; margin: 0; background: none; font: 14px/21px Arial; color: #111111 }
  .b { background: #2563eb; color: #ffffff; border-radius: 6px; padding: 8px 16px; text-align: center }
  ${css}
</style></head><body>${body}</body>`;

const title = single(element("Text", { text: "로그인" }));
const filled = single(element("Button", { text: "확인" }));
const bare = single(
  element("Button", {
    text: "찾기",
    background: null,
    radius: 0,
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
    color: "#111111",
  }),
);
const paragraph = single(
  element("Text", {
    text: "첫 줄은 여기서 끝나고 다음 줄로 이어진다",
    width: { mode: "fixed", value: 120 },
  }),
);
const clipped = single(
  element("Text", {
    text: "A long sentence that does not fit in the narrow box",
    width: { mode: "fixed", value: 120 },
    overflow: "ellipsis",
  }),
);
const ellipsis = (width: number) =>
  page(
    `<main><div style="width:${width}px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">A long sentence that does not fit in the narrow box</div></main>`,
  );
const wrapped = (lineHeight: number) =>
  page(
    `<main><div style="width:120px;line-height:${lineHeight}px">첫 줄은 여기서 끝나고 다음 줄로 이어진다</div></main>`,
  );

const field = (background: string | null) =>
  design({
    root: element("Container", { background }, ["a"]),
    a: element("Input", {
      label: "이메일",
      border: null,
      radius: 0,
      width: { mode: "fixed", value: 200 },
      height: { mode: "fixed", value: 40 },
    }),
  });
/** 배경을 정하지 않은 브라우저 기본 입력창 */
const nativeField = (background: string) =>
  page(
    `<main><input aria-label="이메일"></main>`,
    `body { background: ${background} }
     input { width: 200px; height: 40px; box-sizing: border-box; margin: 0; border: 0; padding: 0; font: 14px/21px Arial; color: #111111 }`,
  );

describe("눈에 같은 화면", () => {
  it.each([
    ["너비를 채우는 블록 제목", title, page("<div><h1>로그인</h1></div>")],
    ["인라인 글자", title, page("<div><span>로그인</span></div>")],
    [
      "링크로 만든 버튼",
      bare,
      page(
        `<div><a href="#" style="color:inherit;text-decoration:none">찾기</a></div>`,
      ),
    ],
    [
      "같은 글자의 링크가 따로 있는 제목",
      title,
      page(`<main><div>로그인</div></main><a href="#">로그인</a>`),
    ],
    [
      "링크 안에만 있는 글자",
      title,
      page(
        `<main><a href="#" style="color:inherit;text-decoration:none">로그인</a></main>`,
      ),
    ],
    [
      "translate로 옮긴 자리",
      filled,
      page(
        `<main><div style="transform:translate(10px,4px);margin:-4px 0 0 -10px"><button class="b">확인</button></div></main>`,
      ),
    ],
    [
      "translate 속성",
      filled,
      page(
        `<main><div style="translate:10px;margin-left:-10px"><button class="b">확인</button></div></main>`,
      ),
    ],
    [
      "칠하는 것이 없는 둥글기",
      bare,
      page(`<main><button style="border-radius:6px">찾기</button></main>`),
    ],
    [
      "그리는 것이 없는 가상 요소",
      filled,
      page(
        `<main><button class="b">확인</button></main>`,
        `.b::after { content: ""; display: block; clear: both }`,
      ),
    ],
    [
      "칠하는 것이 없는 바깥 상자의 크기",
      title,
      page(
        `<main data-samwise-id="${PAGE_ID}/root" style="width:300px"><div>로그인</div></main>`,
      ),
    ],
    [
      "너비를 채우는 제목의 빈 자리에 겹친 요소",
      title,
      page(
        `<h1>로그인</h1><i style="position:absolute;top:0;left:120px;right:0;height:21px;background:red"></i>`,
      ),
    ],
    ["흰 화면의 기본 입력창", field(null), nativeField("#ffffff")],
    ["여러 줄", paragraph, wrapped(21)],
    ["줄임표", clipped, ellipsis(120)],
  ])("%s", async (_, drawn, html) => {
    expect(await differences(drawn, html)).toEqual([]);
  });

  it.each(["ko", ""])(
    "언어('%s')에 따라 다른 기본 글꼴을 실제 페이지의 언어로 그린다",
    async (lang) => {
      const sans = single(
        element("Text", { text: "abc", fontFamily: "sans-serif" }),
      );
      const html = page(
        "<main><div>abc</div></main>",
        "body { font-family: sans-serif }",
      );
      expect(await differences(sans, html, lang)).toEqual([]);
    },
  );
});

describe("눈에 다른 화면", () => {
  it.each([
    [
      "제목이 2px 밀림",
      title,
      page(`<div style="padding-top:2px"><h1>로그인</h1></div>`),
      ["y"],
    ],
    [
      "글자 크기",
      title,
      page(`<div><h1 style="font-size:16px">로그인</h1></div>`),
      ["width", "fontSize"],
    ],
    [
      "칠한 바깥 상자의 크기",
      title,
      page(
        `<main data-samwise-id="${PAGE_ID}/root" style="width:300px;background:#eeeeee"><div>로그인</div></main>`,
      ),
      ["width", "height", "background"],
    ],
    [
      "제목의 글자를 덮은 요소",
      title,
      page(
        `<h1>로그인</h1><i style="position:absolute;top:0;left:0;width:20px;height:21px;background:red"></i>`,
      ),
      ["covered"],
    ],
    [
      "회색 화면의 흰 입력창",
      field("#eeeeee"),
      nativeField("#eeeeee"),
      ["background"],
    ],
    ["여러 줄의 줄 높이", paragraph, wrapped(24), ["y", "height"]],
    ["잘리는 너비", clipped, ellipsis(150), ["width"]],
    [
      "회전한 부모",
      filled,
      page(
        `<main><div style="rotate:180deg"><button class="b">확인</button></div></main>`,
      ),
      ["transforms"],
    ],
    [
      "칠하는 가상 요소",
      filled,
      page(
        `<main><button class="b">확인</button></main>`,
        `.b::after { content: ""; position: absolute; width: 4px; height: 4px; background: red }`,
      ),
      ["pseudoElement"],
    ],
  ])("%s", async (_, drawn, html, expected) => {
    expect(await differences(drawn, html)).toEqual(expected);
  });
});
