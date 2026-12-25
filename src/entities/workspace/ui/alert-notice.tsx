import { useStore } from "zustand";
import { Button, Notice } from "../../../shared/ui";
import { workspaceStore } from "../model/store.ts";

/** 작업 영역 위에 알릴 것이 있으면 보여준다. */
export function AlertNotice() {
  const alert = useStore(workspaceStore, (state) => state.alert);
  if (!alert) return null;
  return (
    <Notice
      tone="error"
      message={alert}
      actions={
        <Button onClick={() => workspaceStore.setState({ alert: null })}>
          닫기
        </Button>
      }
    />
  );
}
