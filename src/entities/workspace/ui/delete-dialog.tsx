import { revealWorkspace } from "../../../shared/api";
import { objectParticle } from "../../../shared/lib/names.ts";
import { Button, Dialog } from "../../../shared/ui";
import {
  checkDeletion,
  type DocumentRef,
  type WorkspaceContents,
} from "../../../shared/ui-spec";
import { errorLine } from "../lib/error-text.ts";
import { brokenFiles } from "../model/contents.ts";
import type { Session } from "../model/session.ts";
import { workspaceStore } from "../model/store.ts";
import {
  DeletionNote,
  useDeletionPreview,
  waitingReason,
} from "./deletion-note.tsx";

/** '관리자 웹의 페이지 '로그인''처럼 쓰는 곳 하나 */
function userText(
  user: DocumentRef,
  contents: WorkspaceContents,
  session: Session,
): string {
  const where =
    user.projectId === null
      ? "워크스페이스"
      : (session.projects.find((project) => project.id === user.projectId)
          ?.name ?? user.projectId);
  const project = contents.projects.find((item) => item.id === user.projectId);
  const found = {
    component: () =>
      contents.components.find(
        (item) => item.owner === user.projectId && item.document.id === user.id,
      )?.document,
    page: () => project?.pages.find((item) => item.id === user.id),
    role: () => project?.roles.find((item) => item.id === user.id),
    scenario: () => project?.scenarios.find((item) => item.id === user.id),
  }[user.kind]();
  const kind = {
    component: "컴포넌트",
    page: "페이지",
    role: "권한",
    scenario: "시나리오",
  }[user.kind];
  return `${where}의 ${kind} '${found?.name ?? user.id}'`;
}

/** 지우기 확인. 지울 수 없으면 막는 이유나 쓰는 곳, 읽지 못한 파일을 보여준다. */
export function DeleteDocumentDialog({
  target,
  name,
  noun,
  session,
  contents,
  onDelete,
  blocked,
  onClose,
}: {
  target: DocumentRef;
  name: string;
  /** 지우는 것의 종류. 예: '페이지' */
  noun: string;
  session: Session;
  contents: WorkspaceContents;
  onDelete: () => void;
  /** 있으면 지금은 지울 수 없는 이유다. */
  blocked?: string;
  onClose: () => void;
}) {
  const check = checkDeletion(contents, target);
  const quoted = `'${name}'${objectParticle(name)}`;
  const cannot = `${quoted} 지울 수 없습니다`;
  // 시나리오와 권한은 이 기기의 것도 함께 지운다.
  const stored =
    (target.kind === "role" || target.kind === "scenario") &&
    target.projectId !== null
      ? {
          kind: target.kind,
          projectId: target.projectId,
          id: target.id,
        }
      : null;
  const preview = useDeletionPreview(check.ok && !blocked ? stored : null);

  if (blocked) {
    return (
      <Dialog open title={cannot} cancelLabel="닫기" onClose={onClose}>
        <p>{blocked}</p>
      </Dialog>
    );
  }

  if (check.ok) {
    return (
      <Dialog
        open
        title={`${quoted} 지울까요?`}
        onClose={onClose}
        actions={
          <Button
            size="lg"
            disabledReason={stored ? waitingReason(preview) : undefined}
            onClick={() => {
              onClose();
              onDelete();
            }}
          >
            {noun} 지우기
          </Button>
        }
      >
        <p>쓰는 곳이 없습니다. 파일을 휴지통으로 옮깁니다.</p>
        {stored && <DeletionNote preview={preview} />}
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
              {userText(user, contents, session)}
            </li>
          ))}
        </ul>
      </Dialog>
    );
  }

  const files = brokenFiles(session).filter(
    ({ file }) =>
      target.projectId === null || file.projectId === target.projectId,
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
            revealWorkspace().catch((error) =>
              workspaceStore.setState({ alert: errorLine(error) }),
            )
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
