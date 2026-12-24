import { type ComponentProps, useEffect, useMemo, useState } from "react";
import {
  DeleteDocumentDialog,
  trashPage,
  useWorkspace,
  workspaceContents,
} from "../../../entities/workspace";
import {
  ElementPanel,
  ElementTree,
  SpecCanvas,
  type SpecEditor,
  useSpecEditor,
} from "../../../features/edit-spec";
import { PageInfo, PageList, shownName } from "../../../features/page-library";
import { useFixElement } from "../../../features/run-inspection";
import type { SpecRef } from "../../../shared/api";
import { fitScale } from "../../../shared/lib/scale.ts";
import { useElementSize } from "../../../shared/lib/use-element-size.ts";
import { IconButton, Select, Truncate } from "../../../shared/ui";
import {
  DEFAULT_VIEWPORT,
  type Id,
  pageHost,
  pageViewports,
  type Viewport,
} from "../../../shared/ui-spec";
import { AppShell } from "../../../widgets/app-shell";
import { findSpot } from "../../../widgets/page-flow";
import { viewportKey, viewportLabel } from "../model/screen";
import { orphanSettings, settingNotes } from "../model/settings";
import { InspectionSection, StaleSettings } from "./inspection-section";
import { useLeaveKey } from "./use-screen-keys";

/** 화면 둘레에 두는 여백. 캔버스의 안쪽 여백과 같고 크기 표시가 들어간다. */
const MARGIN = 48;

type Shell = Omit<
  ComponentProps<typeof AppShell>,
  "list" | "panel" | "header" | "children"
>;

interface Props {
  shell: Shell;
  projectId: Id;
  pageId: Id;
  onBack: () => void;
  /** 뒤로 가기 버튼의 이름 */
  backLabel: string;
  onOpenPage: (id: Id) => void;
  onOpenSource: (ref: SpecRef) => void;
}

/** 고치는 문서가 이 페이지일 때만 그 페이지를 다룬다. */
function usePage(projectId: Id, pageId: Id) {
  const contents = useWorkspace(workspaceContents);
  const editing = useWorkspace((state) => state.editing);
  const project = contents?.projects.find((item) => item.id === projectId);
  const open =
    editing.phase === "editing" &&
    editing.ref.kind === "page" &&
    editing.ref.projectId === projectId &&
    editing.ref.id === pageId;
  const page = open
    ? project?.pages.find((item) => item.id === pageId)
    : undefined;
  return { contents, project, page };
}

/** 화면에 들어오며 초점을 잃었으면 요소 목록에, 목록이 접혀 있으면 작업 영역에 둔다. */
function useEntryFocus(
  ready: boolean,
  tree: HTMLElement | null,
  canvas: HTMLElement | null,
) {
  useEffect(() => {
    if (!(ready && canvas) || document.activeElement !== document.body) return;
    const item = tree?.querySelector<HTMLElement>(
      '[role="treeitem"][tabindex="0"]',
    );
    (item ?? canvas.closest("main"))?.focus();
  }, [ready, tree, canvas]);
}

/**
 * 검수 결과의 '선택자 지정'으로 왔으면 그 요소를 고르고 선택자 칸에 초점을 둔다. 컴포넌트를
 * 열 수 없어 안의 요소를 다룰 수 없으면 가장 가까운 놓은 자리를 고른다.
 */
function useSelectorFocus(pageId: Id, editor: SpecEditor | null) {
  const [wanted, setWanted] = useState<object | null>(null);
  useFixElement(pageId, Boolean(editor), (path) => {
    if (!editor) return;
    const outer = editor.expansion.origins[path]?.placements[0]?.path;
    const found = [path, outer].find(
      (item) => item !== undefined && editor.at(item).target !== null,
    );
    if (found === undefined) return;
    editor.select(found);
    setWanted({});
  });
  useEffect(() => {
    if (!wanted) return;
    const timer = setTimeout(() => {
      const field = document.querySelector<HTMLInputElement>(
        'input[aria-label="선택자"]',
      );
      field?.focus();
      field?.scrollIntoView({ block: "nearest" });
    });
    return () => clearTimeout(timer);
  }, [wanted]);
}

export function PageEditorPage({
  shell,
  projectId,
  pageId,
  onBack,
  backLabel,
  onOpenPage,
  onOpenSource,
}: Props) {
  const view = useWorkspace((state) => state.view);
  const { contents, project, page } = usePage(projectId, pageId);
  const [deleting, setDeleting] = useState<Id | null>(null);
  const [wanted, setWanted] = useState<string | null>(null);
  const [tree, setTree] = useState<HTMLDivElement | null>(null);
  const [canvas, setCanvas] = useState<HTMLDivElement | null>(null);
  const area = useElementSize(canvas?.closest("main") ?? null);

  const viewports = useMemo(
    () => (project ? pageViewports(project, pageId) : [DEFAULT_VIEWPORT]),
    [project, pageId],
  );
  const viewport: Viewport =
    viewports.find((item) => viewportKey(item) === wanted) ??
    viewports[0] ??
    DEFAULT_VIEWPORT;
  const scale = fitScale(viewport, area, MARGIN);

  const host = useMemo(
    () => page && pageHost(page, projectId),
    [page, projectId],
  );
  const editor = useSpecEditor(
    page && host && contents
      ? { document: page, host, library: contents }
      : null,
  );
  useLeaveKey(Boolean(editor?.selected), onBack);
  useEntryFocus(Boolean(editor), tree, canvas);
  useSelectorFocus(pageId, editor);

  const session = view.phase === "open" ? view.session : null;
  const pages = project?.pages ?? [];
  const deletingPage = pages.find((item) => item.id === deleting);
  const refOf = (id: Id) => ({ kind: "page" as const, projectId, id });
  /** 캔버스 없이 만드는 페이지는 지금 페이지에서 가장 가까운 빈자리에 놓는다. */
  const place = (size: Viewport) => {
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
          <IconButton icon="back" label={backLabel} onClick={onBack} />
          <h1 className="min-w-0 flex-1 font-semibold text-base">
            <Truncate text={shownName(page?.name ?? "")} />
          </h1>
          <div className="w-36 shrink-0">
            <Select
              label="화면 크기"
              value={viewportKey(viewport)}
              options={viewports.map((item) => ({
                value: viewportKey(item),
                label: viewportLabel(item),
              }))}
              onChange={setWanted}
            />
          </div>
          <p
            data-scale
            className="w-18 shrink-0 text-right text-muted-foreground"
          >
            비율 {Math.round(scale * 100)}%
          </p>
        </>
      }
      list={
        <>
          <PageList
            place={place}
            onCreated={onOpenPage}
            selectedId={pageId}
            onSelect={onOpenPage}
            onOpen={onOpenPage}
            onDelete={setDeleting}
          />
          {editor && (
            <div
              ref={setTree}
              className="max-h-1/2 shrink-0 overflow-y-auto border-border border-t pb-2"
            >
              <ElementTree
                editor={editor}
                notesOf={(path) => {
                  const target = editor.at(path).target;
                  const placed = target?.type === "placement";
                  return page ? settingNotes(page, path, placed) : [];
                }}
              />
            </div>
          )}
        </>
      }
      panel={
        editor &&
        page &&
        (editor.target ? (
          <ElementPanel editor={editor} onOpenSource={onOpenSource}>
            <InspectionSection editor={editor} page={page} />
          </ElementPanel>
        ) : (
          <>
            <PageInfo key={page.id} page={page} projectId={projectId} />
            <StaleSettings
              page={page}
              paths={orphanSettings(editor.expansion)}
            />
          </>
        ))
      }
    >
      <div ref={setCanvas} className="h-full">
        {editor && scale > 0 && (
          <SpecCanvas
            key={editor.document.id}
            editor={editor}
            width={viewport.width}
            minHeight={viewport.height}
            scale={scale}
            paper
          />
        )}
      </div>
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
