/*
 * `fonts/`에 파일이 없는 글꼴이 이 기기에 있는지 검수용 Chromium에서 본다. 이름은 언어마다 다르게
 * 적힐 수 있어, 대신 쓰는 글꼴이 서로 다른 두 곳에 그려 본다. 둘이 같은 글꼴로 그려지면 있는 것이다.
 */
import type { Browser, CDPSession } from "playwright-core";

const FALLBACKS = ["monospace", "serif"];
/** 거의 모든 글꼴에 있는 글자 */
const SAMPLE = "Ag1";

async function drawnFonts(
  session: CDPSession,
  root: number,
  index: number,
): Promise<string> {
  const { nodeId } = await session.send("DOM.querySelector", {
    nodeId: root,
    selector: `#f${index}`,
  });
  const { fonts } = await session.send("CSS.getPlatformFontsForNode", {
    nodeId,
  });
  // 비어 있으면 그려지기 전이다. 두 곳이 모두 비면 있는 글꼴로 잘못 본다.
  if (fonts.length === 0) throw new Error("기기의 글꼴을 읽지 못했습니다");
  return JSON.stringify(fonts.map((font) => font.familyName).sort());
}

/** `families` 가운데 이 기기에 없는 것 */
export async function missingDeviceFonts(
  browser: Browser,
  families: string[],
): Promise<string[]> {
  if (families.length === 0) return [];
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const names = families.flatMap((family) =>
      FALLBACKS.map((fallback) => ({ family, fallback })),
    );
    await page.setContent("<!doctype html><body></body>");
    await page.evaluate(
      ({ names, sample }) => {
        for (const [index, { family, fallback }] of names.entries()) {
          const span = document.createElement("span");
          span.id = `f${index}`;
          span.style.fontFamily = `${JSON.stringify(family)}, ${fallback}`;
          span.textContent = sample;
          document.body.append(span);
        }
      },
      { names, sample: SAMPLE },
    );
    // 그려지기 전에는 쓰인 글꼴이 비어 있다.
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    const session = await context.newCDPSession(page);
    await session.send("DOM.enable");
    await session.send("CSS.enable");
    const { root } = await session.send("DOM.getDocument", { depth: -1 });
    const missing: string[] = [];
    for (const [index, family] of families.entries()) {
      const first = await drawnFonts(session, root.nodeId, index * 2);
      const second = await drawnFonts(session, root.nodeId, index * 2 + 1);
      if (first !== second) missing.push(family);
    }
    return missing;
  } finally {
    await context.close();
  }
}
