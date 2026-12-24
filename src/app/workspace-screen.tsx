import { useState } from "react";
import {
  openDocument,
  type Session,
  useWorkspace,
  workspaceContents,
} from "../entities/workspace";
import { inOrder } from "../features/page-library";
import { NewProjectDialog } from "../features/project";
import { ComponentEditorPage } from "../pages/component-editor";
import { PageEditorPage } from "../pages/page-editor";
import { PageMainPage } from "../pages/page-main";
import { ScenarioPage, type ScenarioView } from "../pages/scenario";
import type { SpecRef } from "../shared/api";
import { Button, EmptyState } from "../shared/ui";
import type { Id, WorkspaceContents } from "../shared/ui-spec";
import { AppShell, type Section } from "../widgets/app-shell";
import { DocumentNotices, SaveStatusView } from "../widgets/document-status";
import { Checklist, HelpMenu } from "../widgets/onboarding";
import { TitleMenus } from "../widgets/title-menus";
import { useFixNavigation, useRunningNavigation } from "./inspection-host";

/** 지금 보는 화면. `open`이 null이면 페이지 메인이다. */
type Screen =
  | { section: "components" }
  | {
      section: "pages";
      open:
        | null
        /** `back`이 있으면 뒤로 갈 때 그 시나리오의 결과로 간다. */
        | { kind: "page"; id: Id; back?: Id }
        | { kind: "scenario"; id: Id; view: ScenarioView };
    };

type Open = Extract<Screen, { section: "pages" }>["open"];

const PAGE_MAIN: Screen = { section: "pages", open: null };

function NoProject({ session }: { session: Session }) {
  const [creating, setCreating] = useState(false);
  const none = session.projects.length === 0;
  const openable = session.projects.some(
    (project) => project.id && !project.problem,
  );
  const create = (
    <Button variant="primary" onClick={() => setCreating(true)}>
      {none ? "첫 프로젝트 만들기" : "새 프로젝트"}
    </Button>
  );
  let description = "프로젝트가 없습니다.";
  if (!none) {
    description = openable
      ? "창 제목줄의 프로젝트 메뉴에서 프로젝트를 골라 주세요."
      : "열 수 있는 프로젝트가 없습니다. 이유는 프로젝트 메뉴에 있습니다.";
  }
  return (
    <>
      <EmptyState
        description={description}
        action={openable ? undefined : create}
      />
      {creating && <NewProjectDialog onClose={() => setCreating(false)} />}
    </>
  );
}

function exists(
  contents: WorkspaceContents | null,
  projectId: Id | null,
  { kind, id }: NonNullable<Open>,
): boolean {
  const project = contents?.projects.find((item) => item.id === projectId);
  const documents = kind === "page" ? project?.pages : project?.scenarios;
  return documents?.some((item) => item.id === id) ?? false;
}

/**
 * 메뉴와 화면 사이의 이동. 열어 둔 것이 지워지거나, 밖의 변경으로 닫히거나, 프로젝트가
 * 바뀌면 페이지 메인으로 간다.
 */
function useScreen(session: Session) {
  const contents = useWorkspace(workspaceContents);
  const editing = useWorkspace((state) => state.editing);
  const [screen, setScreen] = useState<Screen>({ section: "components" });
  const [projectId, setProjectId] = useState(session.projectId);
  /** 열어 둔 것에서 페이지 메인으로 돌아왔다. */
  const [returned, setReturned] = useState(false);

  const open = screen.section === "pages" ? screen.open : null;
  const closedOutside =
    editing.phase === "closed" &&
    editing.notice !== null &&
    "id" in editing.notice.ref &&
    editing.notice.ref.id === open?.id;
  const lost =
    open !== null &&
    (projectId !== session.projectId ||
      closedOutside ||
      !exists(contents, session.projectId, open));
  if (lost) {
    setScreen(PAGE_MAIN);
    setReturned(true);
  }
  if (projectId !== session.projectId) {
    setProjectId(session.projectId);
    if (projectId !== null) setReturned(false);
  }

  const show = (next: Screen) => {
    setReturned(open !== null && next.section === "pages" && !next.open);
    setScreen(next);
  };

  return {
    screen,
    returned,
    show,
    openPage: (id: Id) => {
      // 결과에서 고치러 왔으면 페이지를 옮겨 다녀도 돌아갈 곳을 지닌다.
      let back: Id | undefined;
      if (open?.kind === "page") back = open.back;
      else if (open?.kind === "scenario" && open.view === "results") {
        back = open.id;
      }
      let opened = false;
      return inOrder(async () => {
        const { projectId } = session;
        if (!projectId) return;
        opened = await openDocument({ kind: "page", projectId, id });
        if (opened) {
          show({ section: "pages", open: { kind: "page", id, back } });
        }
      }).then(() => opened);
    },
    openScenario: (id: Id, view: ScenarioView = "edit") =>
      inOrder(async () => {
        const { projectId } = session;
        if (!projectId) return;
        if (await openDocument({ kind: "scenario", projectId, id })) {
          show({ section: "pages", open: { kind: "scenario", id, view } });
        }
      }),
    openSource: async (ref: SpecRef) => {
      if (await openDocument(ref)) show({ section: "components" });
    },
  };
}

export function WorkspaceScreen({ session }: { session: Session }) {
  const { screen, returned, show, openPage, openScenario, openSource } =
    useScreen(session);
  useFixNavigation({ openScenario, openPage });
  useRunningNavigation(session.projectId, (id) => openScenario(id, "results"));
  const contents = useWorkspace(workspaceContents);
  const goSection = (section: Section) =>
    show(section === "pages" ? PAGE_MAIN : { section });
  /** 메뉴마다의 화면이 `AppShell`에 그대로 넘긴다. */
  const shell = {
    titleCenter: <TitleMenus />,
    titleRight: (
      <>
        <SaveStatusView />
        <HelpMenu />
      </>
    ),
    floating: <Checklist onGo={goSection} />,
    notice: <DocumentNotices />,
    section: screen.section,
    onSectionChange: goSection,
  };

  if (!session.projectId) {
    return (
      <AppShell {...shell}>
        <NoProject session={session} />
      </AppShell>
    );
  }
  if (screen.section === "components") {
    return <ComponentEditorPage shell={shell} />;
  }
  if (screen.open?.kind === "page") {
    const { back } = screen.open;
    const toResults =
      back !== undefined &&
      exists(contents, session.projectId, {
        kind: "scenario",
        id: back,
        view: "edit",
      });
    return (
      <PageEditorPage
        shell={shell}
        projectId={session.projectId}
        pageId={screen.open.id}
        onBack={() => {
          if (toResults) openScenario(back, "results");
          else show(PAGE_MAIN);
        }}
        backLabel={toResults ? "검수 결과로" : "페이지 메인으로"}
        onOpenPage={openPage}
        onOpenSource={openSource}
      />
    );
  }
  if (screen.open?.kind === "scenario") {
    const { open } = screen;
    return (
      <ScenarioPage
        key={open.id}
        shell={shell}
        projectId={session.projectId}
        scenarioId={open.id}
        view={open.view}
        onViewChange={(view) =>
          show({ section: "pages", open: { ...open, view } })
        }
        onBack={() => show(PAGE_MAIN)}
        onOpenPage={openPage}
      />
    );
  }
  return (
    <PageMainPage
      shell={shell}
      returned={returned}
      onEdit={openPage}
      onOpenScenario={openScenario}
      onPlayScenario={(id) => openScenario(id, "play")}
    />
  );
}
