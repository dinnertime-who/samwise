import { useSyncExternalStore } from "react";
import { Button, Dialog } from "../shared/ui";

let answer: ((stop: boolean) => void) | null = null;
const listeners = new Set<() => void>();
const changed = () => {
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** 검수 중에 닫으려 할 때 묻는다. 참이면 검수를 취소하고 닫는다. */
export function askStopInspection(): Promise<boolean> {
  return new Promise((resolve) => {
    answer = (stop) => {
      answer = null;
      changed();
      resolve(stop);
    };
    changed();
  });
}

export function CloseInspectionDialog() {
  const asking = useSyncExternalStore(subscribe, () => answer !== null);
  return (
    <Dialog
      open={asking}
      title="검수를 취소하고 닫을까요?"
      cancelLabel="계속 검수"
      onClose={() => answer?.(false)}
      actions={
        <Button size="lg" onClick={() => answer?.(true)}>
          검수 취소하고 닫기
        </Button>
      }
    >
      <p>이미 실행한 행동은 되돌리지 않습니다.</p>
    </Dialog>
  );
}
