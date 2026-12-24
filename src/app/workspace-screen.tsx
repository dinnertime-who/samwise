import { useState } from "react";
import type { Session } from "../entities/workspace";
import { NewProjectDialog } from "../features/project";
import { ComponentEditorPage } from "../pages/component-editor";
import { PageMainPage } from "../pages/page-main";
import { Button, EmptyState } from "../shared/ui";
import type { Id } from "../shared/ui-spec";
import { AppShell, type Section } from "../widgets/app-shell";
import { DocumentNotices, SaveStatusView } from "../widgets/document-status";
import { Checklist, HelpMenu } from "../widgets/onboarding";
import { TitleMenus } from "../widgets/title-menus";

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

export function WorkspaceScreen({ session }: { session: Session }) {
  const [section, setSection] = useState<Section>("components");
  /** 페이지 메인에서 열기를 고른 페이지. 페이지 편집 화면이 아직 없어 읽는 곳이 없다. */
  const [, setPageInEditor] = useState<Id | null>(null);
  /** 메뉴마다의 화면이 `AppShell`에 그대로 넘긴다. */
  const shell = {
    titleCenter: <TitleMenus />,
    titleRight: (
      <>
        <SaveStatusView />
        <HelpMenu />
      </>
    ),
    floating: <Checklist onGo={setSection} />,
    notice: <DocumentNotices />,
    section,
    onSectionChange: setSection,
  };

  if (!session.projectId) {
    return (
      <AppShell {...shell}>
        <NoProject session={session} />
      </AppShell>
    );
  }
  if (section === "components") return <ComponentEditorPage shell={shell} />;
  return <PageMainPage shell={shell} onEdit={setPageInEditor} />;
}
