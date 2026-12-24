import {
  type ComponentProps,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  DeleteDocumentDialog,
  editDocument,
  getWorkspaceState,
  openDocument,
  trashPage,
  useWorkspace,
  workspaceContents,
} from "../../../entities/workspace";
import {
  createNewPage,
  inOrder,
  PageList,
  shownName,
} from "../../../features/page-library";
import { InspectionButton } from "../../../features/run-inspection";
import { pageOrder, ScenarioList } from "../../../features/scenario-library";
import { Button, EmptyState } from "../../../shared/ui";
import {
  DEFAULT_VIEWPORT,
  type Id,
  type Position,
  pageViewports,
} from "../../../shared/ui-spec";
import { AppShell } from "../../../widgets/app-shell";
import { PageFlow, type PageFlowHandle } from "../../../widgets/page-flow";
import { ScenarioMark, ScenarioNote } from "./scenario-result";
import { useLostFocus } from "./use-lost-focus";

type Shell = Omit<
  ComponentProps<typeof AppShell>,
  "list" | "panel" | "children"
>;

/** 프로젝트마다 고른 시나리오. 시나리오 화면에서 돌아오면 이어서 강조한다. */
const pickedScenarios = new Map<Id, Id | null>();

export function PageMainPage({
  shell,
  returned,
  onEdit,
  onOpenScenario,
  onPlayScenario,
}: {
  shell: Shell;
  /** 연 페이지에서 돌아왔으면 캔버스를 옮기지 않고 그 페이지에 초점을 둔다. */
  returned: boolean;
  onEdit: (pageId: Id) => void;
  onOpenScenario: (scenarioId: Id) => void;
  onPlayScenario: (scenarioId: Id) => void;
}) {
  const view = useWorkspace((state) => state.view);
  const contents = useWorkspace(workspaceContents);
  const editing = useWorkspace((state) => state.editing);
  const flow = useRef<PageFlowHandle>(null);
  const [deleting, setDeleting] = useState<Id | null>(null);
  const [returning, setReturning] = useState(returned);
  const [, redraw] = useState(0);

  const session = view.phase === "open" ? view.session : null;
  const projectId = session?.projectId ?? null;
  const project = contents?.projects.find((item) => item.id === projectId);
  const nodes = useMemo(
    () =>
      project?.pages.map((page) => ({
        id: page.id,
        position: page.position,
        page,
        viewport: pageViewports(project, page.id)[0] ?? DEFAULT_VIEWPORT,
      })) ?? [],
    [project],
  );

  const scenarioId = (projectId && pickedScenarios.get(projectId)) || null;
  const scenario = project?.scenarios.find((item) => item.id === scenarioId);
  // 페이지를 고치는 동안에도 시나리오가 그대로면 같은 객체다.
  const highlighted = useMemo(() => {
    const order = scenario && pageOrder(scenario);
    return order?.size ? order : undefined;
  }, [scenario]);

  const openRef = editing.phase === "editing" ? editing.ref : null;
  const selectedId =
    openRef?.kind === "page" && openRef.projectId === projectId
      ? openRef.id
      : null;

  useEffect(() => {
    if (!returning) return;
    setReturning(false);
    if (selectedId) {
      flow.current?.reveal(selectedId, { focus: true, keepView: true });
    }
  }, [returning, selectedId]);

  useLostFocus(flow, project?.pages, returned && !selectedId);

  if (!session || !projectId || !contents || !project) {
    return <AppShell {...shell}>{null}</AppShell>;
  }

  const refOf = (id: Id) => ({ kind: "page" as const, projectId, id });
  const select = (id: Id) =>
    inOrder(async () => {
      await openDocument(refOf(id));
    });

  const move = (id: Id, to: (from: Position) => Position) =>
    inOrder(async () => {
      if (!(await openDocument(refOf(id)))) return;
      // 방금 연 문서는 그 사이의 변경을 담고 있으므로 지금의 내용에서 읽는다.
      const current = workspaceContents(getWorkspaceState());
      const page = current?.projects
        .find((item) => item.id === projectId)
        ?.pages.find((item) => item.id === id);
      if (page) editDocument({ ...page, position: to(page.position) });
    });

  const creation = {
    place: (size: typeof DEFAULT_VIEWPORT) =>
      flow.current?.findSpot(size) ?? { x: 0, y: 0 },
    onCreated: (id: Id) => {
      select(id);
      flow.current?.reveal(id, { focus: true });
    },
  };
  const deletingPage = project.pages.find((page) => page.id === deleting);
  const pick = (id: Id | null) => {
    pickedScenarios.set(projectId, id);
    redraw((count) => count + 1);
  };

  return (
    <AppShell
      {...shell}
      list={
        <PageList
          {...creation}
          selectedId={selectedId}
          onSelect={(id, { keyboard }) => {
            select(id);
            flow.current?.reveal(id, { focus: keyboard });
          }}
          onOpen={onEdit}
          onDelete={setDeleting}
        />
      }
      panel={
        <ScenarioList
          selectedId={scenario?.id ?? null}
          onSelect={pick}
          onOpen={(id) => {
            pick(id);
            onOpenScenario(id);
          }}
          actions={(id) => (
            <>
              <Button
                onClick={() => {
                  pick(id);
                  onPlayScenario(id);
                }}
              >
                재생
              </Button>
              <InspectionButton projectId={projectId} scenarioId={id} />
            </>
          )}
          mark={(id, picked) => (
            <ScenarioMark
              projectId={projectId}
              scenarioId={id}
              picked={picked}
            />
          )}
          note={(id, picked) => (
            <ScenarioNote
              projectId={projectId}
              scenarioId={id}
              picked={picked}
            />
          )}
        />
      }
    >
      {project.pages.length === 0 ? (
        <EmptyState
          description="아직 페이지가 없습니다."
          action={
            <Button
              variant="primary"
              onClick={() => createNewPage(project.pages, creation)}
            >
              첫 페이지 만들기
            </Button>
          }
        />
      ) : (
        <PageFlow
          ref={flow}
          viewKey={`${session.path}|${projectId}`}
          nodes={nodes}
          contents={contents}
          projectId={projectId}
          selectedId={selectedId}
          highlighted={highlighted}
          onSelect={select}
          onOpen={onEdit}
          onMove={move}
          onDelete={setDeleting}
        />
      )}
      {deletingPage && (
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
