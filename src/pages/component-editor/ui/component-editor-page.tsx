import { type ComponentProps, useMemo } from "react";
import {
  openDocument,
  useWorkspace,
  workspaceContents,
} from "../../../entities/workspace";
import {
  ComponentInfo,
  ComponentList,
} from "../../../features/component-library";
import {
  ElementPanel,
  ElementTree,
  SpecCanvas,
  type SpecEditor,
  useSpecEditor,
} from "../../../features/edit-spec";
import type { SpecRef } from "../../../shared/api";
import { EmptyState } from "../../../shared/ui";
import { componentHost, type LibraryComponent } from "../../../shared/ui-spec";
import { AppShell } from "../../../widgets/app-shell";

type Shell = Omit<
  ComponentProps<typeof AppShell>,
  "list" | "panel" | "children"
>;

const openSource = (ref: SpecRef) => void openDocument(ref);

/**
 * 선택한 것이 없으면 컴포넌트의 정보를, 있으면 그 요소의 값을 보여준다. 요소가 하나뿐인
 * 컴포넌트는 선택과 상관없이 정보와 그 요소의 값을 함께 보여준다.
 */
function Panel({
  editor,
  component,
}: {
  editor: SpecEditor;
  component: LibraryComponent;
}) {
  const { spec } = editor.document;
  const single = Object.keys(spec.elements).length === 1;
  if (editor.selection.length > 1 || (!single && editor.target)) {
    return <ElementPanel editor={editor} onOpenSource={openSource} />;
  }
  return (
    <ComponentInfo key={component.document.id} component={component}>
      {single && (
        <ElementPanel
          editor={editor.at(spec.root)}
          onOpenSource={openSource}
          header={false}
        />
      )}
    </ComponentInfo>
  );
}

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

  const owner = component?.owner ?? null;
  const document = component?.document;
  const host = useMemo(
    () => document && componentHost({ owner, document }, projectId),
    [document, owner, projectId],
  );
  const editor = useSpecEditor(
    document && host && contents ? { document, host, library: contents } : null,
  );
  const root = editor?.expansion.spec.elements[editor.expansion.spec.root];

  return (
    <AppShell
      {...shell}
      list={
        <>
          <ComponentList
            openId={component?.document.id ?? null}
            onOpen={openDocument}
          />
          {editor && (
            <div className="max-h-1/2 shrink-0 overflow-y-auto border-border border-t pb-2">
              <ElementTree editor={editor} />
            </div>
          )}
        </>
      }
      panel={
        editor && component && <Panel editor={editor} component={component} />
      }
    >
      {editor && (
        <SpecCanvas
          key={editor.document.id}
          editor={editor}
          width={root?.props.width.mode === "fill" ? "area" : "content"}
          minHeight={0}
        />
      )}
      {!component && hasAny && (
        <EmptyState description="목록에서 컴포넌트를 골라 주세요." />
      )}
    </AppShell>
  );
}
