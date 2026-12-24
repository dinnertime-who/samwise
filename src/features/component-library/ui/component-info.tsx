import { type ReactNode, useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import {
  editDocument,
  errorLine,
  showAlert,
  useWorkspace,
  workspaceContents,
} from "../../../entities/workspace";
import { revealSpec } from "../../../shared/api";
import {
  Button,
  Field,
  PanelHeader,
  PanelSection,
  Tag,
  TextField,
} from "../../../shared/ui";
import type { LibraryComponent } from "../../../shared/ui-spec";
import { sortCategories, tagOf } from "../model/list";
import { libraryStore } from "../model/store";
import { namesOf } from "../model/text";
import { CategoryField } from "./category-field";
import { DeleteDialog } from "./delete-dialog";
import { MoveSection } from "./move-section";
import { UsageSection } from "./usage-section";

/** 연 컴포넌트의 이름, 분류, 소속과 쓰는 곳. */
export function ComponentInfo({
  component,
  children,
}: {
  component: LibraryComponent;
  /** 쓰는 곳과 파일 다루기 사이에 넣는 구역 */
  children?: ReactNode;
}) {
  const view = useWorkspace((state) => state.view);
  const contents = useWorkspace(workspaceContents);
  const naming = useStore(libraryStore, (state) => state.naming);
  const [deleting, setDeleting] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const { owner, document } = component;

  useEffect(() => {
    if (naming !== document.id) return;
    libraryStore.setState({ naming: null });
    nameInput.current?.focus();
    nameInput.current?.select();
  }, [naming, document.id]);

  if (view.phase !== "open" || !contents) return null;
  const { session } = view;
  const { projectId } = session;
  const names = namesOf(contents, session.projects);
  const categories = sortCategories(
    contents.components
      .filter((item) => item.owner === null || item.owner === projectId)
      .map((item) => item.document.category),
  ).filter(Boolean);

  return (
    <>
      <PanelHeader title={document.name || "이름 없음"} />
      <PanelSection title="컴포넌트 정보">
        <Field label="이름">
          <TextField
            ref={nameInput}
            label="이름"
            value={document.name}
            onCommit={(value) => {
              const name = value.trim();
              if (name) editDocument({ ...document, name });
            }}
          />
        </Field>
        <Field label="분류">
          <CategoryField
            value={document.category}
            categories={categories}
            onCommit={(category) => editDocument({ ...document, category })}
          />
        </Field>
        <Field label="소속">
          <Tag>{tagOf(owner)}</Tag>
        </Field>
        {projectId && (
          <div className="ml-21">
            <MoveSection
              component={component}
              contents={contents}
              names={names}
              projectId={projectId}
            />
          </div>
        )}
      </PanelSection>
      <UsageSection component={component} contents={contents} names={names} />
      {children}
      <PanelSection>
        <div className="flex gap-4">
          <Button
            variant="text"
            icon="folder"
            onClick={() =>
              revealSpec({
                kind: "component",
                projectId: owner,
                id: document.id,
              }).catch((error) => showAlert(errorLine(error)))
            }
          >
            폴더 보기
          </Button>
          <Button variant="text" onClick={() => setDeleting(true)}>
            지우기
          </Button>
        </div>
      </PanelSection>
      {deleting && (
        <DeleteDialog
          component={component}
          session={session}
          contents={contents}
          names={names}
          onClose={() => setDeleting(false)}
        />
      )}
    </>
  );
}
