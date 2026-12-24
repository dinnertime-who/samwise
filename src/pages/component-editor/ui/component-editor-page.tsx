import type { ComponentProps } from "react";
import {
  openDocument,
  useWorkspace,
  workspaceContents,
} from "../../../entities/workspace";
import {
  ComponentInfo,
  ComponentList,
} from "../../../features/component-library";
import { EmptyState } from "../../../shared/ui";
import { AppShell } from "../../../widgets/app-shell";
import { ComponentPreview } from "./component-preview";

type Shell = Omit<
  ComponentProps<typeof AppShell>,
  "list" | "panel" | "children"
>;

export function ComponentEditorPage({ shell }: { shell: Shell }) {
  const contents = useWorkspace(workspaceContents);
  const editing = useWorkspace((state) => state.editing);
  const ref = editing.phase === "editing" ? editing.ref : null;
  const component =
    ref?.kind === "component"
      ? contents?.components.find(
          (item) => item.owner === ref.projectId && item.document.id === ref.id,
        )
      : undefined;
  const projectId = useWorkspace((state) =>
    state.view.phase === "open" ? state.view.session.projectId : null,
  );
  // 목록에 나오는 것과 같은 범위를 센다.
  const hasAny = Boolean(
    contents?.components.some(
      (item) => item.owner === null || item.owner === projectId,
    ),
  );

  return (
    <AppShell
      {...shell}
      list={
        <ComponentList
          openId={component?.document.id ?? null}
          onOpen={openDocument}
        />
      }
      panel={
        component && (
          <ComponentInfo key={component.document.id} component={component} />
        )
      }
    >
      {component && contents && (
        <ComponentPreview component={component} contents={contents} />
      )}
      {!component && hasAny && (
        <EmptyState description="목록에서 컴포넌트를 골라 주세요." />
      )}
    </AppShell>
  );
}
