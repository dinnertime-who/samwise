import { AlertNotice } from "../../../entities/workspace";
import { AppShell, IconRail } from "../../../widgets/app-shell";
import { WorkspaceMenu } from "../../../widgets/workspace-menu";

/** 컴포넌트 페이지. 아직 비어 있다. */
export function ComponentsPage() {
  return (
    <AppShell
      title={<WorkspaceMenu />}
      rail={<IconRail />}
      notice={<AlertNotice />}
    />
  );
}
