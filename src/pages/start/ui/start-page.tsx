import { dismissAlert, useWorkspace } from "../../../entities/workspace";
import { AddByDrop } from "../../../features/workspace-setup";
import { Button, Notice } from "../../../shared/ui";
import { AppShell } from "../../../widgets/app-shell";
import { StartIntro } from "./start-intro";
import { WorkspaceSection } from "./workspace-section";

export function StartPage() {
  const alert = useWorkspace((state) => state.alert);

  return (
    <AppShell
      notice={
        alert && (
          <Notice
            tone="error"
            message={alert}
            actions={<Button onClick={dismissAlert}>닫기</Button>}
          />
        )
      }
    >
      <div className="flex h-full border-border border-t">
        <div className="flex w-2/5 shrink-0 items-center justify-center border-border border-r">
          <div className="w-80">
            <StartIntro />
          </div>
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="relative h-full overflow-y-auto px-12 py-10">
            <WorkspaceSection />
          </div>
          <AddByDrop />
        </div>
      </div>
    </AppShell>
  );
}
