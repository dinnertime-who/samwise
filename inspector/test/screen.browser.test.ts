import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DesignServer } from "../src/design/server.ts";
import { inspectScreen, type ScreenRequest } from "../src/screen.ts";
import { OTHER_WAY, PLAIN } from "./login.html.ts";
import {
  design,
  elementsOf,
  launch,
  loginElements,
  openHtml,
  openPage,
  PAGE_ID,
  serveDesign,
} from "./support.ts";

const login = design(loginElements());

let browser: Browser;
let actual: Page;
let designPage: Page;
let server: DesignServer;

beforeAll(async () => {
  browser = await launch();
  actual = await openPage(browser);
  designPage = await openPage(browser);
  server = await serveDesign(login);
  await designPage.goto(server.url);
});

afterAll(async () => {
  await browser?.close();
  await server?.close();
});

async function inspect(html: string, over: Partial<ScreenRequest> = {}) {
  await openHtml(actual, html);
  return inspectScreen({
    actual,
    design: designPage,
    pageId: PAGE_ID,
    elements: elementsOf(login),
    timeoutMs: 1500,
    stableMs: 200,
    ...over,
  });
}

const summary = (failures: Awaited<ReturnType<typeof inspect>>["failures"]) =>
  failures.map((failure) =>
    failure.kind === "valueMismatch"
      ? `${failure.path}.${failure.property} ${JSON.stringify(failure.design)} ${JSON.stringify(failure.actual)}`
      : JSON.stringify(failure),
  );

describe("손으로 짠 페이지와 설계의 비교", () => {
  it("같게 짠 화면은 차이가 없다", async () => {
    const result = await inspect(PLAIN);
    expect(summary(result.failures)).toEqual([]);
    expect(result.unchecked).toEqual([{ path: "root", reason: "noWayToFind" }]);
  });

  it("같은 모양을 다른 방법으로 만들어도 차이가 없다", async () => {
    const result = await inspect(OTHER_WAY);
    expect(summary(result.failures)).toEqual([]);
  });

  it("버튼 높이를 2px 바꾸면 그것만 나온다", async () => {
    const taller = PLAIN.replace(
      "button { box-sizing: border-box;",
      "button { height: 39px; box-sizing: border-box;",
    );
    const result = await inspect(taller);
    expect(summary(result.failures)).toEqual(["submit.height 37 39"]);
  });

  it("가려진 요소와 잘린 글자를 알린다", async () => {
    const broken = PLAIN.replace(
      "</main>",
      `</main><div style="position:fixed;left:0;top:0;width:200px;height:50px;background:red"></div>`,
    ).replace(
      "h1 {",
      "h1 { width: 30px; overflow: hidden; white-space: nowrap;",
    );
    const result = await inspect(broken);
    const properties = result.failures.map(
      (failure) => failure.kind === "valueMismatch" && failure.property,
    );
    expect(properties).toEqual(["width", "truncated", "covered"]);
  });

  it("늦게 그려지는 요소를 기다리고 문서의 맨 위에서 읽는다", async () => {
    const late = PLAIN.replace(
      "<button>로그인</button>",
      `<script>setTimeout(() => {
        document.querySelector("main").insertAdjacentHTML("beforeend", "<button>로그인</button>");
        document.body.style.height = "2000px";
        scrollTo(0, 300);
      }, 500)</script>`,
    );
    const result = await inspect(late, { timeoutMs: 3000 });
    expect(summary(result.failures)).toEqual([]);
  });

  it("끝나지 않는 움직임은 안정되지 않음으로 알리고 비교를 계속한다", async () => {
    const moving = PLAIN.replace(
      "button {",
      "@keyframes slide { to { margin-left: 100px } } button { animation: slide 5s linear infinite alternate;",
    );
    const result = await inspect(moving, { timeoutMs: 600 });
    expect(result.failures[0]).toEqual({ kind: "unstableScreen" });
    expect(result.actual.title).toBeDefined();
  });

  it("없는 요소는 없음, 둘 이상이면 여럿으로 알린다", async () => {
    const twice = PLAIN.replace(
      "<button>로그인</button>",
      "<button>로그인</button><button>로그인</button>",
    ).replace("<h1>로그인</h1>", "");
    const result = await inspect(twice);
    // 제목이 없어 아래 요소가 함께 올라간 것도 차이로 나온다.
    const missing = result.failures.filter(
      (failure) => failure.kind === "elementNotFound",
    );
    expect(missing).toEqual([
      { kind: "elementNotFound", path: "title", reason: "none", count: 0 },
      { kind: "elementNotFound", path: "submit", reason: "multiple", count: 2 },
    ]);
  });

  it("선택자, data-samwise-id, 종류와 글자 순서로 찾고 같은 요소를 가리키면 알린다", async () => {
    const elements = elementsOf(
      design(loginElements(), { title: { selector: "h1" } }),
    );
    const marked = PLAIN.replace(
      "<h1>",
      `<h1 data-samwise-id="${PAGE_ID}/submit">`,
    );
    const result = await inspect(marked, { elements });
    expect(
      result.matches.map((match) =>
        match.status === "found" ? [match.path, match.by] : [match.path],
      ),
    ).toEqual([
      ["root"],
      ["title", "selector"],
      ["email", "kindAndText"],
      ["secret", "kindAndText"],
      ["submit", "samwiseId"],
    ]);
    expect(result.failures).toContainEqual({
      kind: "sameElement",
      paths: ["title", "submit"],
    });
  });
});
