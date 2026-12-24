import { listFonts } from "../../../shared/api/index.ts";
import { registerFonts } from "../../../shared/ui-spec/render/fonts.ts";
import { errorLine } from "../lib/error-text.ts";
import { epochNow } from "./epoch.ts";
import { NO_FONTS, workspaceStore } from "./store.ts";

let latest = 0;

/**
 * 글꼴을 다시 읽어 등록한다. 그 사이 다른 워크스페이스를 열었거나 더 늦게 부른 것이 있으면
 * 결과를 버린다.
 */
export async function loadFonts(): Promise<void> {
  latest += 1;
  const call = latest;
  const at = epochNow();
  const stale = () => call !== latest || at !== epochNow();
  try {
    const { fonts, problems } = await listFonts();
    if (stale()) return;
    const { failed } = await registerFonts(fonts);
    if (stale()) return;
    const families = [...new Set(fonts.map(({ family }) => family))].sort();
    const files = fonts.map(
      ({ family, weightMin, weightMax, italic, hash }) => ({
        family,
        weightMin,
        weightMax,
        italic,
        hash,
      }),
    );
    workspaceStore.setState({ fonts: { families, files, problems, failed } });
  } catch (error) {
    if (!stale()) workspaceStore.setState({ alert: errorLine(error) });
  }
}

/** 등록한 글꼴을 뺀다. 읽는 중인 것의 결과도 버린다. */
export function clearFonts(): void {
  latest += 1;
  workspaceStore.setState({ fonts: NO_FONTS });
  // 등록한 것이 없는 환경(테스트)에서는 문서를 건드리지 않는다.
  if (typeof document !== "undefined") void registerFonts([]);
}
