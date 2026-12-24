import { createStore } from "zustand/vanilla";
import { errorLine, showAlert } from "../../../entities/workspace";
import {
  type ComponentListState,
  loadAppState,
  updateAppState,
} from "../../../shared/api";
import type { Id } from "../../../shared/ui-spec";

export const libraryStore = createStore<{
  /** 이 기기에 기억하는 필터와 정렬 */
  list: ComponentListState;
  /** 방금 만들어 이름 칸에 초점을 둘 컴포넌트 */
  naming: Id | null;
}>()(() => ({
  list: { scope: "all", sort: "category" },
  naming: null,
}));

let loaded = false;

export function loadListState(): void {
  if (loaded) return;
  loaded = true;
  loadAppState()
    .then(({ componentList }) => libraryStore.setState({ list: componentList }))
    .catch(() => {
      loaded = false;
    });
}

export function changeListState(patch: Partial<ComponentListState>): void {
  const list = { ...libraryStore.getState().list, ...patch };
  libraryStore.setState({ list });
  updateAppState({ componentList: list }).catch((error) =>
    showAlert(errorLine(error)),
  );
}
