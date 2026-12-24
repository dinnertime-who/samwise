import { createStore } from "zustand/vanilla";
import {
  type ChromiumState,
  chromiumState,
  downloadChromium,
  type InspectionState,
  inspectionState,
  onChromiumChanged,
  onInspectionChanged,
} from "../../../shared/api/index.ts";
import { mirrorOf } from "./mirror.ts";

export const inspectionStore = createStore<{
  inspection: InspectionState;
  chromium: ChromiumState;
}>()(() => ({
  inspection: { phase: "idle" },
  chromium: { state: "missing" },
}));

const inspection = mirrorOf<InspectionState>((value) =>
  inspectionStore.setState({ inspection: value }),
);
const chromium = mirrorOf<ChromiumState>((value) =>
  inspectionStore.setState({ chromium: value }),
);

/** 검수 중이다. 이동과 지우기를 막고, 앱을 닫기 전에 묻는다. */
export function inspectingNow({ phase }: InspectionState): boolean {
  return phase === "preparing" || phase === "confirming" || phase === "running";
}

export function inspectionNow(): InspectionState {
  return inspectionStore.getState().inspection;
}

let watching = false;

/** 앱을 켤 때 한 번. 이벤트를 먼저 이은 뒤 지금 상태를 읽는다. */
export async function watchInspection(): Promise<void> {
  if (watching) return;
  watching = true;
  await onInspectionChanged(inspection.receive);
  await onChromiumChanged(chromium.receive);
  await inspection.read(inspectionState);
  await chromium.read(chromiumState);
}

/** 없으면 받기 시작한다. 이미 있으면 'installed'를 돌려준다. */
export function fetchChromium(): Promise<ChromiumState> {
  return chromium.read(downloadChromium);
}
