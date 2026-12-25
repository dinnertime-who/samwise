import { errorLine, showAlert } from "../../../entities/workspace";
import { revealWorkspace } from "../../../shared/api";
import { Button, Dialog } from "../../../shared/ui";
import type {
  DocumentRef,
  ElementReference,
  UnreadableFile,
  WorkspaceContents,
} from "../../../shared/ui-spec";
import type { Blocked, SpecEditor } from "./use-spec-editor.ts";

const KIND: Record<DocumentRef["kind"], string> = {
  component: "컴포넌트",
  page: "페이지",
  role: "권한",
  scenario: "시나리오",
};

function nameOf(library: WorkspaceContents, ref: DocumentRef): string {
  const project = library.projects.find(({ id }) => id === ref.projectId);
  const documents = {
    component: library.components.map((item) => item.document),
    page: project?.pages ?? [],
    role: project?.roles ?? [],
    scenario: project?.scenarios ?? [],
  }[ref.kind];
  const found = documents.find(({ id }) => id === ref.id);
  return `${KIND[ref.kind]} '${found?.name ?? ref.id}'`;
}

const USES: Record<ElementReference["type"], string> = {
  action: "행동",
  expectation: "기대 결과",
  elementSetting: "요소별 설정",
  override: "바꾼 값",
};

function fileName({ kind, id }: UnreadableFile): string {
  return kind === "project" ? "project.json" : `${kind}s/${id ?? "?"}.json`;
}

function rows(library: WorkspaceContents, blocked: Blocked): string[] {
  if (blocked.action !== "delete") {
    return blocked.places.map((place) => nameOf(library, place));
  }
  const { check } = blocked;
  if (check.reason === "unreadableFiles") return check.files.map(fileName);
  return [
    ...new Set(
      check.users.map(
        (user) => `${nameOf(library, user.document)}의 ${USES[user.type]}`,
      ),
    ),
  ];
}

function describe(blocked: Blocked): { title: string; reason: string } {
  if (blocked.action === "add") {
    return {
      title: "요소를 더할 수 없습니다",
      reason:
        "이 컴포넌트를 놓고 자식을 넣은 곳이 있습니다. 아래에서 자식을 뺀 뒤 더해 주세요.",
    };
  }
  if (blocked.action === "wrap") {
    return {
      title: "여기에는 이어 그릴 수 없습니다",
      reason:
        "요소 하나짜리 컴포넌트이고 아래에서 쓰고 있습니다. 이어 그리면 거기서 바꾼 값이 사라집니다. 새 컴포넌트를 만들어 그려 주세요.",
    };
  }
  return {
    title: "지울 수 없습니다",
    reason:
      blocked.check.reason === "inUse"
        ? "아래에서 이 요소를 가리키고 있습니다. 가리키는 값을 없앤 뒤 지워 주세요."
        : "읽지 못한 파일이 있어 쓰는 곳을 확인하지 못했습니다. 앱 밖에서 고치거나 지워 주세요.",
  };
}

/** 지우거나 더하지 못한 이유와 쓰는 곳 */
export function BlockedDialog({ editor }: { editor: SpecEditor }) {
  const { blocked, library } = editor;
  const text = blocked && describe(blocked);
  const unreadable =
    blocked?.action === "delete" && blocked.check.reason === "unreadableFiles";
  return (
    // 창 안의 누르기가 캔버스의 선택을 바꾸지 않게 한다.
    <div onPointerDown={(event) => event.stopPropagation()}>
      <Dialog
        open={blocked !== null}
        width={440}
        title={text?.title ?? ""}
        cancelLabel="닫기"
        onClose={editor.dismissBlocked}
        actions={
          unreadable && (
            <Button
              onClick={() =>
                revealWorkspace().catch((error) => showAlert(errorLine(error)))
              }
            >
              폴더 보기
            </Button>
          )
        }
      >
        {blocked && (
          <>
            <p>{text?.reason}</p>
            <ul className="mt-2 max-h-60 overflow-y-auto">
              {rows(library, blocked).map((row) => (
                <li
                  key={row}
                  className="break-all border-border border-t py-1.5"
                >
                  {row}
                </li>
              ))}
            </ul>
          </>
        )}
      </Dialog>
    </div>
  );
}
