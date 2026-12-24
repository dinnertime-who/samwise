import { useEffect, useState } from "react";
import {
  loginProgressText,
  progressAnnouncement,
  progressNodes,
  ResultGraph,
} from "../../../features/inspection-result";
import type { InspectionState } from "../../../shared/api";
import type { Id } from "../../../shared/ui-spec";

export type Running = Extract<InspectionState, { phase: "running" }>;

function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** 진행 중의 그래프. 초는 화면이 센다. */
export function Progressing({
  state,
  positions,
  selected,
  onSelect,
}: {
  state: Running;
  positions: Record<Id, number>;
  selected: Id | null;
  onSelect: (stepId: Id) => void;
}) {
  const now = useNow();
  const { steps } = state.display;
  const { progress } = state;
  const login = loginProgressText(progress, now);
  return (
    <div className="shrink-0 border-border border-b">
      {(state.canceling || login) && (
        <p className="px-4 pt-2 font-semibold">
          {state.canceling ? "취소하는 중" : login}
        </p>
      )}
      <ResultGraph
        nodes={progressNodes(steps, progress, now)}
        positions={positions}
        selected={selected}
        onSelect={onSelect}
      />
      <p role="status" className="sr-only">
        {progressAnnouncement(steps, progress)}
      </p>
    </div>
  );
}
