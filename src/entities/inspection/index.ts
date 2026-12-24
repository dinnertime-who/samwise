import { useStore } from "zustand";
import { inspectionStore } from "./model/store.ts";

export {
  fetchChromium,
  inspectingNow,
  inspectionNow,
  watchInspection,
} from "./model/store.ts";

export function useInspection() {
  return useStore(inspectionStore, (state) => state.inspection);
}

export function useChromium() {
  return useStore(inspectionStore, (state) => state.chromium);
}

/** 검수의 상태가 바뀔 때마다 부른다. */
export function subscribeInspection(listener: () => void): () => void {
  return inspectionStore.subscribe(listener);
}
