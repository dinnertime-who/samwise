import { type ComponentProps, useState } from "react";
import {
  DeleteDocumentDialog,
  trashPage,
  useWorkspace,
  workspaceContents,
} from "../../../entities/workspace";
import { PageInfo, PageList, shownName } from "../../../features/page-library";
import type { SpecRef } from "../../../shared/api";
import { IconButton, Truncate } from "../../../shared/ui";
import { DEFAULT_VIEWPORT, type Id } from "../../../shared/ui-spec";
import { AppShell } from "../../../widgets/app-shell";
import { findSpot } from "../../../widgets/page-flow";

type Shell = Omit<
  ComponentProps<typeof AppShell>,
  "list" | "panel" | "header" | "children"
>;

export function PageEditorPage({
  shell,
  projectId,
  pageId,
  onBack,
  onOpenPage,
}: {
  shell: Shell;
  projectId: Id;
  pageId: Id;
  onBack: () => void;
  onOpenPage: (id: Id) => void;
  onOpenSource: (ref: SpecRef) => void;
}) {
  const view = useWorkspace((state) => state.view);
  const contents = useWorkspace(workspaceContents);
  const [deleting, setDeleting] = useState<Id | null>(null);
  const session = view.phase === "open" ? view.session : null;
  const pages =
    contents?.projects.find((item) => item.id === projectId)?.pages ?? [];
  const page = pages.find((item) => item.id === pageId);
  const deletingPage = pages.find((item) => item.id === deleting);

  const refOf = (id: Id) => ({ kind: "page" as const, projectId, id });
  /** 캔버스 없이 만드는 페이지는 지금 페이지에서 가장 가까운 빈자리에 놓는다. */
  const place = (size: typeof DEFAULT_VIEWPORT) => {
    const { x, y } = page?.position ?? { x: 0, y: 0 };
    return findSpot(
      pages.map((item) => ({ ...item.position, ...DEFAULT_VIEWPORT })),
      size,
      { x: x + size.width / 2, y: y + size.height / 2 },
    );
  };

  return (
    <AppShell
      {...shell}
      header={
        <>
          <IconButton icon="back" label="페이지 메인으로" onClick={onBack} />
          <h1 className="min-w-0 font-semibold text-title">
            <Truncate text={shownName(page?.name ?? "")} />
          </h1>
        </>
      }
      list={
        <PageList
          place={place}
          onCreated={onOpenPage}
          selectedId={pageId}
          onSelect={onOpenPage}
          onOpen={onOpenPage}
          onDelete={setDeleting}
        />
      }
      panel={page && <PageInfo page={page} projectId={projectId} />}
    >
      {deletingPage && session && contents && (
        <DeleteDocumentDialog
          target={refOf(deletingPage.id)}
          name={shownName(deletingPage.name)}
          noun="페이지"
          session={session}
          contents={contents}
          onDelete={() => trashPage(refOf(deletingPage.id))}
          onClose={() => setDeleting(null)}
        />
      )}
    </AppShell>
  );
}
