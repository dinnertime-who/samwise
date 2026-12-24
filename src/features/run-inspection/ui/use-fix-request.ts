import { useEffect } from "react";
import { type FixRequest, type FixSpot, takeFix } from "../model/flow";
import { useFlow } from "./use-attempt";

/** 고칠 곳으로 가 달라는 요청. 그 화면을 여는 곳이 본다. */
export function useFixRequest(): FixRequest | null {
  return useFlow((state) => state.fix);
}

/** 연 페이지 편집에서 요청한 요소를 보여준다. */
export function useFixElement(
  pageId: string,
  ready: boolean,
  show: (path: string) => void,
): void {
  const fix = useFixRequest();
  // 요청이 새로 왔거나 화면이 준비됐을 때 한 번. `show`는 그릴 때마다 새 함수다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 위와 같음
  useEffect(() => {
    if (!(ready && fix && "pageId" in fix && fix.path)) return;
    if (fix.pageId !== pageId) return;
    takeFix(fix);
    show(fix.path);
  }, [fix, ready, pageId]);
}

/** 연 시나리오 화면에서 요청한 자리를 보여준다. */
export function useFixSpot(
  scenarioId: string,
  ready: boolean,
  show: (spot: FixSpot) => void,
): void {
  const fix = useFixRequest();
  // 요청이 새로 왔거나 화면이 준비됐을 때 한 번. `show`는 그릴 때마다 새 함수다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 위와 같음
  useEffect(() => {
    if (!(ready && fix && "scenarioId" in fix)) return;
    if (fix.scenarioId !== scenarioId) return;
    takeFix(fix);
    show(fix.spot);
  }, [fix, ready, scenarioId]);
}
