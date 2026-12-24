/* 같은 명세를 앱의 CSS가 있는 화면과 설계 페이지에 그리면 모양이 같아야 한다. */
import { existsSync, readFileSync } from "node:fs";
import type { Browser, Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { designHandle, showDesign } from "../src/design/page.ts";
import type { SnapshotFont } from "../src/design/server.ts";
import { type MeasureTarget, measure } from "../src/measure/measure.ts";
import {
  createComponentRef,
  type Design,
  design,
  element,
  elementsOf,
  launch,
  openApp,
  openPage,
  PAGE_ID,
  serveDesign,
  VIEWPORT,
} from "./support.ts";

const card = {
  owner: null,
  document: {
    formatVersion: 1 as const,
    id: "card",
    name: "카드",
    category: "",
    elementNames: {},
    spec: {
      root: "root",
      elements: {
        root: element(
          "Container",
          {
            direction: "horizontal",
            justify: "space-between",
            align: "center",
            border: { width: 1, color: "#d4d4d8", style: "dashed" },
            radius: 8,
            shadow: { x: 0, y: 2, blur: 4, spread: 0, color: "#00000033" },
          },
          ["name", "action"],
        ),
        name: element("Text", { text: "이름", underline: true }),
        action: element("Button", { text: "열기" }),
      },
    },
  },
};

const screen = (family: string): Design => {
  const placed = createComponentRef("card");
  placed.props.overrides = { action: { text: "Delete" } };
  return design(
    {
      root: element("Container", { gap: 8 }, ["a", "b", "long", "field"]),
      a: createComponentRef("card"),
      b: placed,
      long: element("Text", {
        fontFamily: family,
        text: "A long sentence that does not fit in the narrow box",
        width: { mode: "fixed", value: 120 },
        overflow: "ellipsis",
        letterSpacing: 0.5,
      }),
      field: element("Input", {
        fontFamily: family,
        label: "Search",
        placeholder: "Type here",
        width: { mode: "hug" },
      }),
    },
    {},
    [card],
  );
};

const FILES = {
  narrow: "/System/Library/Fonts/Supplemental/Arial.ttf",
  wide: "/System/Library/Fonts/Supplemental/Courier New.ttf",
};

const font = (path: string): SnapshotFont => ({
  family: "Samwise Test",
  weightMin: 400,
  weightMax: 400,
  italic: false,
  fileName: path.endsWith("Arial.ttf") ? "narrow.ttf" : "wide.ttf",
  hash: "1",
  bytes: readFileSync(path),
});

let browser: Browser;

beforeAll(async () => {
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
});

async function read(page: Page, drawn: Design) {
  const targets: MeasureTarget[] = [];
  for (const one of elementsOf(drawn)) {
    targets.push({ element: one, handle: await designHandle(page, one.path) });
  }
  const values = await measure(page, targets);
  return Object.fromEntries(
    values.map((value, index) => [targets[index]?.element.path, value]),
  );
}

/** 편집 화면 구실을 하는 문서를 연다. 글꼴 파일은 모두 내줄 수 있게 둔다. */
async function appPage(fonts: SnapshotFont[] = []) {
  const page = await openPage(browser);
  await openApp(page, fonts);
  await page.waitForFunction(() => "showInApp" in window);
  return page;
}

async function inApp(page: Page, drawn: Design, fonts: SnapshotFont[] = []) {
  const registered = fonts.map(({ bytes: _, ...one }) => ({
    ...one,
    url: `/fonts/${one.fileName}`,
  }));
  await page.evaluate(
    ([expansion, list, width]) => window.showInApp(expansion, list, width),
    [drawn.expansion, registered, VIEWPORT.width] as const,
  );
  return read(page, drawn);
}

async function inDesignPage(drawn: Design, fonts: SnapshotFont[] = []) {
  const server = await serveDesign(drawn, fonts);
  const page = await openPage(browser);
  try {
    await page.goto(server.url);
    const shown = await showDesign(page, {
      pageId: PAGE_ID,
      // 앱 문서의 언어
      lang: "ko",
      fills: {},
    });
    expect(shown.failedFonts).toEqual([]);
    return await read(page, drawn);
  } finally {
    await server.close();
  }
}

describe("같은 모양", () => {
  it("네 가지 컴포넌트와 묶음의 위치, 크기, 글자 값이 같다", async () => {
    const drawn = screen("sans-serif");
    const app = await inApp(await appPage(), drawn);
    const page = await inDesignPage(drawn);
    expect(Object.keys(page)).toContain("b/action");
    expect(page["b/action"]?.text).toMatchObject({ content: "Delete" });
    expect(page.long?.text).toMatchObject({ truncated: true });
    expect(app).toEqual(page);
  });

  it.skipIf(!Object.values(FILES).every(existsSync))(
    "워크스페이스를 바꾸면 같은 이름의 다른 글꼴로 그린다",
    async () => {
      const drawn = screen("Samwise Test");
      // 편집 화면은 워크스페이스를 바꿔도 같은 문서에 글꼴을 다시 등록한다.
      const app = await appPage(Object.values(FILES).map(font));
      const used: unknown[] = [];
      for (const file of [FILES.narrow, FILES.wide]) {
        const fonts = [font(file)];
        const shown = await inApp(app, drawn, fonts);
        expect(shown).toEqual(await inDesignPage(drawn, fonts));
        used.push(shown.field?.text);
      }
      expect(used).toMatchObject([
        { fonts: ["Arial"] },
        { fonts: ["Courier New"] },
      ]);
    },
  );
});
