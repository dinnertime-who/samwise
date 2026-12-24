import type { ElementHandle, Page } from "playwright-core";
import type { DesignRequest } from "../../../src/shared/inspection/index.ts";
import type { ElementPath } from "../../../src/shared/ui-spec/index.ts";

/** 설계 페이지에 페이지 하나를 그리게 하고 다 그려질 때까지 기다린다. */
export async function showDesign(
  page: Page,
  request: DesignRequest,
): Promise<{ failedFonts: string[] }> {
  await page.waitForFunction(() => window.samwiseDesign !== undefined);
  return page.evaluate((wanted) => {
    const api = window.samwiseDesign;
    if (!api) throw new Error("설계 페이지가 아닙니다");
    return api.show(wanted);
  }, request);
}

/** 그려진 설계 요소. 그리는 틀의 그림자 영역 안에서 찾는다. */
export async function designHandle(
  page: Page,
  path: ElementPath,
): Promise<ElementHandle<Element>> {
  const handle = await page.$(`[data-path="${path}"]`);
  if (!handle) throw new Error(`설계 페이지에 요소 ${path}가 없습니다`);
  return handle;
}
