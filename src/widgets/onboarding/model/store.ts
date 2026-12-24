import { createStore } from "zustand/vanilla";
import { errorLine, showAlert } from "../../../entities/workspace";
import {
  loadAppState,
  type OnboardingState,
  updateAppState,
} from "../../../shared/api";

export const onboardingStore = createStore<{
  /** 앱 데이터에서 읽기 전에는 null */
  saved: OnboardingState | null;
  /** 도움말에서 안내를 다시 여는 중 */
  replaying: boolean;
  /** 도움말에서 연 체크리스트는 모두 했어도 보인다. */
  reopened: boolean;
}>()(() => ({ saved: null, replaying: false, reopened: false }));

let loading = false;

export function loadOnboarding(): void {
  if (loading) return;
  loading = true;
  loadAppState()
    .then(({ onboarding }) => onboardingStore.setState({ saved: onboarding }))
    .catch(() => {
      loading = false;
    });
}

/** 진행 상태는 통째로 저장되므로 바꾸는 곳은 여기뿐이다. */
function save(patch: Partial<OnboardingState>): void {
  const { saved } = onboardingStore.getState();
  if (!saved) return;
  const next = { ...saved, ...patch };
  onboardingStore.setState({ saved: next });
  updateAppState({ onboarding: next }).catch((error) =>
    showAlert(errorLine(error)),
  );
}

export function replayTour(): void {
  onboardingStore.setState({ replaying: true });
}

export function closeTour(): void {
  onboardingStore.setState({ replaying: false });
  if (onboardingStore.getState().saved?.tour === "new") save({ tour: "done" });
}

export function openChecklist(): void {
  onboardingStore.setState({ reopened: true });
  save({ checklist: "open" });
}

export function closeChecklist(): void {
  onboardingStore.setState({ reopened: false });
  save({ checklist: "hidden" });
}

export function recordDone(ids: string[]): void {
  const { saved } = onboardingStore.getState();
  if (!saved) return;
  const added = ids.filter((id) => !saved.done.includes(id));
  if (added.length) save({ done: [...saved.done, ...added] });
}

/** 재생은 저장된 명세에 남지 않아 끝까지 재생했을 때 적는다. */
export function recordPlayed(): void {
  recordDone(["play"]);
}

/** 검수는 저장된 명세에 남지 않아 통과나 실패로 끝났을 때 적는다. */
export function recordInspected(): void {
  recordDone(["inspect"]);
}
