/* 앱 화면의 CSS가 적용된 문서에 그리는 틀을 놓는다. 편집 화면이 설계를 그리는 상황이다. */
import { createRoot } from "react-dom/client";
import "../../../src/app/styles/index.css";
import type { Expansion } from "../../../src/shared/ui-spec/index.ts";
import {
  type FontFile,
  registerFonts,
  SpecFrame,
} from "../../../src/shared/ui-spec/render/index.ts";

declare global {
  interface Window {
    showInApp(
      expansion: Expansion,
      fonts: FontFile[],
      width: number,
    ): Promise<void>;
  }
}

const root = createRoot(document.getElementById("root") as HTMLElement);
let drawn = 0;

window.showInApp = async (expansion, fonts, width) => {
  await registerFonts(fonts);
  drawn += 1;
  await new Promise<void>((resolve) => {
    // 물려받는 값이 틀 안으로 새면 값이 달라진다.
    root.render(
      <div className="flex flex-col text-body uppercase italic">
        <SpecFrame
          key={drawn}
          ref={(handle) => {
            if (handle) resolve();
          }}
          expansion={expansion}
          width={width}
          minHeight={600}
          interactive={false}
          unresolvedLabel={() => ""}
        />
      </div>,
    );
  });
  await document.fonts.ready;
};
