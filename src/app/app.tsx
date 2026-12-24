import { lazy, Suspense } from "react";
import { dismissSwitchFailure, useWorkspace } from "../entities/workspace";
import { OpenFailureView } from "../features/workspace-setup";
import { StartPage } from "../pages/start";
import { Dialog } from "../shared/ui";
import { AppShell } from "../widgets/app-shell";
import { LeaveDialog } from "../widgets/document-status";
import { CloseInspectionDialog } from "./close-inspection";
import { InspectionHost } from "./inspection-host";
import { WorkspaceScreen } from "./workspace-screen";

// 부품을 한눈에 보는 화면. 개발 서버와 `tauri build --debug`의 `?ui`, `?ui=editor`,
// `?ui=scenario`, `?ui=result` 에서만 열리고 배포 번들에는 들어가지 않는다.
// 조건을 여기에 그대로 적어야 번들러가 걷어낸다.
const UiGallery =
  import.meta.env.DEV || import.meta.env.TAURI_ENV_DEBUG === "true"
    ? lazy(() => import("../pages/ui-gallery"))
    : null;

function Screen() {
  const view = useWorkspace((state) => state.view);
  if (view.phase === "open") return <WorkspaceScreen session={view.session} />;
  if (view.phase === "start") return <StartPage />;
  return (
    <AppShell>
      {view.phase === "opening" && (
        <p role="status" className="pt-40 text-center text-muted-foreground">
          {view.name} 여는 중
        </p>
      )}
    </AppShell>
  );
}

function SwitchFailureDialog() {
  const failure = useWorkspace((state) => state.switchFailure);
  return (
    <Dialog
      open={failure !== null}
      width={440}
      title="워크스페이스를 열지 못했습니다"
      cancelLabel="닫기"
      onClose={dismissSwitchFailure}
    >
      {failure && (
        <OpenFailureView failure={failure} onDone={dismissSwitchFailure} />
      )}
    </Dialog>
  );
}

function App() {
  const gallery = new URLSearchParams(window.location.search).get("ui");
  if (UiGallery && gallery !== null) {
    return (
      <Suspense>
        <UiGallery view={gallery} />
      </Suspense>
    );
  }
  return (
    <>
      <Screen />
      <SwitchFailureDialog />
      <LeaveDialog />
      <InspectionHost />
      <CloseInspectionDialog />
    </>
  );
}

export default App;
