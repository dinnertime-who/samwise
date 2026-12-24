import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import {
  type Browser,
  type Page as BrowserPage,
  chromium,
} from "playwright-core";
import { inject } from "vitest";
import {
  type BaseElement,
  type BaseElementType,
  createComponentRef,
  createElement,
  createPage,
  type ElementOfType,
  type ElementSetting,
  type Expansion,
  expandSpec,
  type PageDocument,
  pageHost,
  type Spec,
  type SpecElement,
  type WorkspaceContents,
} from "../../src/shared/ui-spec/index.ts";
import { designElements } from "../src/design/elements.ts";
import { type SnapshotFont, startDesignServer } from "../src/design/server.ts";

export const PAGE_ID = "login";
export const VIEWPORT = { width: 800, height: 600 };

export function launch(): Promise<Browser> {
  return chromium.launch();
}

export async function openPage(browser: Browser): Promise<BrowserPage> {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
  });
  return context.newPage();
}

type Props<T extends BaseElementType> = Partial<ElementOfType<T>["props"]>;

export function element<T extends BaseElementType>(
  type: T,
  props: Props<T>,
  children: string[] = [],
): SpecElement {
  const created: BaseElement = createElement(type);
  const merged = {
    ...created.props,
    // 문서의 언어에 따라 달라지지 않게 글꼴을 정해 둔다.
    ...("fontFamily" in created.props && { fontFamily: "Arial" }),
    ...props,
  };
  return { ...created, props: merged, children } as SpecElement;
}

const fixed = (value: number) => ({ mode: "fixed" as const, value });

/** 제목, 입력창 둘, 버튼이 세로로 놓인 로그인 화면. 버튼이 맨 끝이다. */
export function loginElements(): Spec["elements"] {
  return {
    root: element(
      "Container",
      {
        gap: 12,
        padding: { top: 24, right: 24, bottom: 24, left: 24 },
      },
      ["title", "email", "secret", "submit"],
    ),
    title: element("Text", {
      text: "로그인",
      fontSize: 24,
      fontWeight: 700,
    }),
    email: element("Input", {
      width: fixed(320),
      label: "이메일",
      placeholder: "name@example.com",
    }),
    secret: element("Input", {
      width: fixed(320),
      label: "비밀번호",
      inputType: "password",
    }),
    submit: element("Button", {
      width: fixed(320),
      text: "로그인",
      radius: 100,
    }),
  };
}

export interface Design {
  expansion: Expansion;
  page: PageDocument;
}

export function design(
  elements: Spec["elements"],
  settings: Record<string, ElementSetting> = {},
  components: WorkspaceContents["components"] = [],
): Design {
  const page: PageDocument = {
    ...createPage({ name: PAGE_ID }),
    id: PAGE_ID,
    spec: { root: "root", elements },
    elementSettings: settings,
  };
  const library = { components, unreadable: [], projects: [] };
  return {
    page,
    expansion: expandSpec(library, pageHost(page, "admin")),
  };
}

export const elementsOf = ({ expansion, page }: Design) =>
  designElements(expansion, page.elementSettings);

export { createComponentRef };

export async function serveDesign(
  { expansion }: Design,
  fonts: SnapshotFont[] = [],
) {
  return startDesignServer({
    bundleDir: inject("designBundle"),
    pages: { [PAGE_ID]: expansion },
    fonts,
  });
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
};

/** 폴더의 파일을 `http://app.test/`에서 연다. */
export async function openApp(page: BrowserPage, fonts: SnapshotFont[] = []) {
  const folder = inject("appBundle");
  await page.route("http://app.test/**", async (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    const font = fonts.find((one) => path === `/fonts/${one.fileName}`);
    if (font) {
      await route.fulfill({ body: Buffer.from(font.bytes) });
      return;
    }
    const name = path === "/" ? "index.html" : path.slice(1);
    const body = await readFile(join(folder, name)).catch(() => null);
    if (!body) {
      await route.fulfill({ status: 404 });
      return;
    }
    await route.fulfill({ body, contentType: TYPES[extname(name)] });
  });
  await page.goto("http://app.test/");
}

/** 실제 페이지 구실을 하는, 손으로 짠 HTML을 연다. */
export async function openHtml(page: BrowserPage, html: string, lang = "ko") {
  await page.setContent(`<!doctype html><html lang="${lang}">${html}</html>`);
}
