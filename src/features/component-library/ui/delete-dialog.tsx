import {
  DeleteDocumentDialog,
  type Session,
  trashComponent,
} from "../../../entities/workspace";
import type {
  LibraryComponent,
  WorkspaceContents,
} from "../../../shared/ui-spec";

export function DeleteDialog({
  component: { owner, document },
  session,
  contents,
  onClose,
}: {
  component: LibraryComponent;
  session: Session;
  contents: WorkspaceContents;
  onClose: () => void;
}) {
  const ref = {
    kind: "component" as const,
    projectId: owner,
    id: document.id,
  };
  return (
    <DeleteDocumentDialog
      target={ref}
      name={document.name}
      noun="컴포넌트"
      session={session}
      contents={contents}
      onDelete={() => trashComponent(ref)}
      onClose={onClose}
    />
  );
}
