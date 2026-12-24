import { createRoot } from "react-dom/client";
import type {
  DesignFill,
  DesignRequest,
  DesignSpec,
} from "../../shared/inspection/index.ts";
import type { ElementPath, Expansion } from "../../shared/ui-spec/index.ts";
import {
  registerFonts,
  SpecFrame,
  type SpecFrameHandle,
} from "../../shared/ui-spec/render/index.ts";

/** 비밀번호를 다루는 입력창이 '입력됨'임을 보이는 글자 */
const ENTERED = "••••••";

const container = document.getElementById("root") as HTMLElement;
const root = createRoot(container);

async function load(): Promise<DesignSpec> {
  const response = await fetch("./spec.json");
  return response.json() as Promise<DesignSpec>;
}

const loaded = load().then(async (spec) => {
  const { failed } = await registerFonts(spec.fonts);
  return { spec, failedFonts: failed };
});

/** 변하는 글자를 넣은 스펙 */
function withTexts(
  expansion: Expansion,
  fills: DesignRequest["fills"],
): Expansion {
  const elements = { ...expansion.spec.elements };
  for (const [path, fill] of Object.entries(fills)) {
    const element = elements[path];
    if (fill.type !== "text" || !element) continue;
    elements[path] = {
      ...element,
      props: { ...element.props, text: fill.text },
    } as typeof element;
  }
  return { ...expansion, spec: { ...expansion.spec, elements } };
}

function inputValue(fill: DesignFill): string | null {
  if (fill.type === "inputValue") return fill.value;
  return fill.type === "inputEntered" ? ENTERED : null;
}

function fillInputs(frame: SpecFrameHandle, fills: DesignRequest["fills"]) {
  for (const [path, fill] of Object.entries(fills)) {
    const value = inputValue(fill);
    const element = frame.find(path as ElementPath);
    if (value !== null && element instanceof HTMLInputElement) {
      element.value = value;
    }
  }
}

const noLabel = () => "";
let drawn = 0;

function draw(expansion: Expansion, lang: string): Promise<SpecFrameHandle> {
  return new Promise((resolve) => {
    const ready = (handle: SpecFrameHandle | null) => {
      if (handle) resolve(handle);
    };
    drawn += 1;
    root.render(
      <SpecFrame
        key={drawn}
        ref={ready}
        expansion={expansion}
        width={window.innerWidth}
        minHeight={window.innerHeight}
        interactive={false}
        unresolvedLabel={noLabel}
        lang={lang}
      />,
    );
  });
}

const nextFrame = () =>
  new Promise((resolve) => requestAnimationFrame(() => resolve(null)));

window.samwiseDesign = {
  async show({ pageId, lang, fills }) {
    const { spec, failedFonts } = await loaded;
    const expansion = spec.pages[pageId];
    if (!expansion) throw new Error(`페이지 ${pageId}가 없습니다`);
    const frame = await draw(withTexts(expansion, fills), lang);
    // 그림자 영역 안의 내용은 틀이 손잡이를 준 다음 그려진다.
    await nextFrame();
    fillInputs(frame, fills);
    await document.fonts.ready;
    await nextFrame();
    return { failedFonts };
  },
};
