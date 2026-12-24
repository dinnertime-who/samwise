import { useState } from "react";
import {
  DeleteDocumentDialog,
  editDocument,
  errorLine,
  showAlert,
  trashPage,
  useWorkspace,
  workspaceContents,
} from "../../../entities/workspace";
import { revealSpec } from "../../../shared/api";
import { sortCategories } from "../../../shared/lib/names.ts";
import {
  Button,
  CategoryField,
  Field,
  PanelHeader,
  PanelSection,
  TextField,
} from "../../../shared/ui";
import type { Id, PageDocument } from "../../../shared/ui-spec";
import { shownName } from "../model/list";
import { normalizePagePath } from "../model/path";

/** 연 페이지의 이름, 분류, URL 경로. 고치는 것은 지금 연 문서다. */
export function PageInfo({
  page,
  projectId,
}: {
  page: PageDocument;
  projectId: Id;
}) {
  const view = useWorkspace((state) => state.view);
  const contents = useWorkspace(workspaceContents);
  const [deleting, setDeleting] = useState(false);

  if (view.phase !== "open" || !contents) return null;
  const categories = sortCategories(
    contents.projects
      .find((project) => project.id === projectId)
      ?.pages.map((item) => item.category) ?? [],
  ).filter(Boolean);
  const ref = { kind: "page" as const, projectId, id: page.id };

  return (
    <>
      <PanelHeader title={shownName(page.name)} />
      <PanelSection title="페이지 정보">
        <Field label="이름">
          <TextField
            label="이름"
            value={page.name}
            onCommit={(value) => {
              const name = value.trim();
              if (name) editDocument({ ...page, name });
            }}
          />
        </Field>
        <Field label="분류">
          <CategoryField
            value={page.category}
            categories={categories}
            onCommit={(category) => editDocument({ ...page, category })}
          />
        </Field>
        <Field label="URL 경로">
          <TextField
            label="URL 경로"
            value={page.path}
            onCommit={(value) =>
              editDocument({ ...page, path: normalizePagePath(value) })
            }
          />
        </Field>
      </PanelSection>
      <PanelSection>
        <div className="flex gap-4">
          <Button
            variant="text"
            icon="folder"
            onClick={() =>
              revealSpec(ref).catch((error) => showAlert(errorLine(error)))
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
        <DeleteDocumentDialog
          target={ref}
          name={shownName(page.name)}
          noun="페이지"
          session={view.session}
          contents={contents}
          onDelete={() => trashPage(ref)}
          onClose={() => setDeleting(false)}
        />
      )}
    </>
  );
}
