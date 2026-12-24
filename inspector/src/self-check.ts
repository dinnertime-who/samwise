import { type Browser, chromium } from "playwright-core";
import type { Message } from "./protocol";

const PAGE = `<!doctype html><button style="all:initial;display:block;height:44px">확인</button>`;

/** 포장된 앱 안에서 Chromium을 띄워 값을 읽을 수 있는지 확인한다. */
export async function selfCheck(
  onBrowser: (browser: Browser) => void,
): Promise<Message> {
  const browser = await chromium.launch();
  onBrowser(browser);
  const page = await browser.newPage();
  await page.setContent(PAGE);
  const box = await page.locator("button").boundingBox();
  await browser.close();
  if (!box) {
    return { type: "failed", message: "버튼의 크기를 읽지 못했습니다" };
  }
  return {
    type: "selfCheckDone",
    browserVersion: browser.version(),
    buttonHeight: box.height,
  };
}
