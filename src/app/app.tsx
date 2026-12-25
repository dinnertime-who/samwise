import { dismissSwitchFailure, useWorkspace } from "../entities/workspace";
import { OpenFailureView } from "../features/workspace-setup";
import { ComponentsPage } from "../pages/components";
import { StartPage } from "../pages/start";
import { Dialog } from "../shared/ui";
import { AppShell } from "../widgets/app-shell";

function Screen() {
  const view = useWorkspace((state) => state.view);
  if (view.phase === "open") return <ComponentsPage />;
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
  return (
    <>
      <Screen />
      <SwitchFailureDialog />
    </>
  );
}

export default App;
