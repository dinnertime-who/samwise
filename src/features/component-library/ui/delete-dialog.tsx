import {
  brokenFiles,
  errorLine,
  type Session,
  showAlert,
  trashComponent,
} from "../../../entities/workspace";
import { revealWorkspace } from "../../../shared/api";
import { Button, Dialog } from "../../../shared/ui";
import {
  checkDeletion,
  type DocumentRef,
  type LibraryComponent,
  type WorkspaceContents,
} from "../../../shared/ui-spec";
import { type Names, objectParticle } from "../model/text";

/** '관리자 웹의 페이지 로그인'처럼 쓰는 곳 하나 */
function userText(
  user: DocumentRef,
  contents: WorkspaceContents,
  names: Names,
): string {
  const where =
    user.projectId === null ? "워크스페이스" : names.project(user.projectId);
  if (user.kind === "component") {
    return `${where}의 컴포넌트 '${names.component(user.id, user.projectId)}'`;
  }
  const page = contents.projects
    .find((project) => project.id === user.projectId)
    ?.pages.find((item) => item.id === user.id);
  return `${where}의 페이지 '${page?.name ?? user.id}'`;
}

export function DeleteDialog({
  component: { owner, document },
  session,
  contents,
  names,
  onClose,
}: {
  component: LibraryComponent;
  session: Session;
  contents: WorkspaceContents;
  names: Names;
  onClose: () => void;
}) {
  const { id, name } = document;
  const check = checkDeletion(contents, {
    kind: "component",
    projectId: owner,
    id,
  });
  const cannot = `'${name}'${objectParticle(name)} 지울 수 없습니다`;

  if (check.ok) {
    return (
      <Dialog
        open
        title={`'${name}'${objectParticle(name)} 지울까요?`}
        onClose={onClose}
        actions={
          <Button
            size="lg"
            onClick={() => {
              onClose();
              trashComponent({ kind: "component", projectId: owner, id });
            }}
          >
            컴포넌트 지우기
          </Button>
        }
      >
        <p>쓰는 곳이 없습니다. 파일을 휴지통으로 옮깁니다.</p>
      </Dialog>
    );
  }

  if (check.reason === "inUse") {
    return (
      <Dialog
        open
        width={440}
        title={cannot}
        cancelLabel="닫기"
        onClose={onClose}
      >
        <p>쓰는 곳에서 먼저 빼 주세요.</p>
        <ul className="mt-2 max-h-60 overflow-y-auto">
          {check.users.map((user) => (
            <li
              key={`${user.kind}/${user.projectId}/${user.id}`}
              className="break-all border-line border-t py-1.5"
            >
              {userText(user, contents, names)}
            </li>
          ))}
        </ul>
      </Dialog>
    );
  }

  const files = brokenFiles(session).filter(
    ({ file }) => owner === null || file.projectId === owner,
  );
  return (
    <Dialog
      open
      width={440}
      title={cannot}
      cancelLabel="닫기"
      onClose={onClose}
      actions={
        <Button
          size="lg"
          onClick={() =>
            revealWorkspace().catch((error) => showAlert(errorLine(error)))
          }
        >
          폴더 보기
        </Button>
      }
    >
      <p>
        읽지 못한 파일이 쓰고 있는지 확인할 수 없습니다. 앱 밖에서 고치거나 지운
        뒤 다시 시도해 주세요.
      </p>
      <ul className="mt-2 max-h-60 overflow-y-auto">
        {files.map(({ where, why }) => (
          <li key={where} className="border-line border-t py-1.5">
            <p className="break-all font-semibold">{where}</p>
            <p className="text-sub">{why}</p>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
