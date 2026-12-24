import { type ReactNode, useCallback } from "react";
import { useInspection } from "../../../entities/inspection";
import {
  describeError,
  errorLine,
  showAlert,
  useWorkspace,
  workspaceContents,
} from "../../../entities/workspace";
import {
  type InspectionBlock,
  type InspectionState,
  revealWorkspace,
} from "../../../shared/api";
import { Button, Dialog } from "../../../shared/ui";
import type { Id, RunProblem } from "../../../shared/ui-spec";
import {
  cancel,
  close,
  closeSaveFailure,
  confirm,
  requestFix,
  resume,
  start,
} from "../model/flow";
import { ConfirmDialog } from "./confirm-dialog";
import { DownloadDialog } from "./download-dialog";
import { ScrollArea } from "./scroll-area";
import { useFlow, useProjectInspection } from "./use-attempt";

/** 권한의 비밀번호를 등록하는 창에 넘기는 것 */
export interface PasswordRequest {
  projectId: Id;
  roleId: Id;
  /** 비밀번호의 출처가 될 검수 주소 */
  address: string;
  reason: string;
  /** 등록을 마쳤다. 막혔던 검수를 이어 간다. */
  onRegistered: () => void;
  onClose: () => void;
}

/** 검수를 막는 문제의 목록을 그리는 데 넘기는 것 */
export interface ProblemsRequest {
  projectId: Id;
  scenarioId: Id;
  problems: RunProblem[];
  /** 고칠 곳으로 가기 전에 창을 닫는다. */
  onLeave: () => void;
}

function passwordReason(
  block: Extract<
    InspectionBlock,
    { reason: "passwordMissing" | "originMismatch" }
  >,
  roleName: string,
): string {
  if (block.reason === "passwordMissing") {
    return `'${roleName}' 권한의 비밀번호가 이 기기에 등록되어 있지 않습니다.`;
  }
  return `'${roleName}' 권한의 비밀번호는 ${block.registered}에만 입력합니다. 지금 검수 주소 ${block.requested}에 쓰려면 다시 등록해 주세요.`;
}

const STORE_HELP = {
  locked: "키체인 접근에서 로그인 키체인의 잠금을 푼 뒤 다시 시도해 주세요.",
  denied: "다시 시도한 뒤 macOS가 묻는 창에서 '허용'을 골라 주세요.",
  failed: "잠시 뒤 다시 시도해 주세요.",
} as const;

function SaveFailureDialog() {
  const target = useFlow((state) => state.saveFailed);
  const editing = useWorkspace((state) => state.editing);
  const status = editing.phase === "editing" ? editing.save : null;
  const reason =
    status?.type === "failed" ? describeError(status.error) : undefined;
  const conflict = status?.type === "conflict";
  return (
    <Dialog
      open={target !== null}
      width={440}
      title="저장하지 못해 검수를 시작하지 않았습니다"
      onClose={closeSaveFailure}
      actions={
        !conflict && (
          <Button
            size="lg"
            variant="primary"
            data-autofocus
            onClick={() => {
              closeSaveFailure();
              if (target) void start(target);
            }}
          >
            다시 시도
          </Button>
        )
      }
    >
      {conflict && (
        <p>
          밖에서 바뀐 파일이 있습니다. 작업 영역 위에서 어느 내용을 남길지 먼저
          골라 주세요.
        </p>
      )}
      {reason && (
        <>
          <p className="break-all text-actual">{reason.detail}</p>
          <p className="mt-1">{reason.next}</p>
        </>
      )}
    </Dialog>
  );
}

function SecretStoreDialog({
  block,
  onRetry,
  onClose,
}: {
  block: Extract<InspectionBlock, { reason: "secretStore" }> | null;
  onRetry: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={block !== null}
      width={440}
      title="보안 저장소를 열 수 없습니다"
      cancelLabel="닫기"
      onClose={onClose}
      actions={
        <Button size="lg" variant="primary" data-autofocus onClick={onRetry}>
          다시 시도
        </Button>
      }
    >
      {block && (
        <>
          <p>{STORE_HELP[block.unavailable]}</p>
          <p className="mt-1 break-all text-label text-sub">{block.message}</p>
        </>
      )}
    </Dialog>
  );
}

function MissingFonts({ fonts }: { fonts: string[] }) {
  if (fonts.length === 0) return null;
  return (
    <>
      <p>다음 글꼴이 없습니다.</p>
      <ul className="list-disc pl-5">
        {fonts.map((font) => (
          <li key={font} className="break-all font-semibold">
            {font}
          </li>
        ))}
      </ul>
      <p className="mt-1">
        워크스페이스의 fonts/ 폴더에 글꼴 파일을 넣거나 이 기기에 설치해 주세요.
      </p>
      <Button
        variant="text"
        onClick={() =>
          revealWorkspace().catch((error) => showAlert(errorLine(error)))
        }
      >
        폴더 보기
      </Button>
    </>
  );
}

function RefusedDialog({
  state,
  renderProblems,
  onClose,
}: {
  state: Extract<InspectionState, { phase: "refused" }> | null;
  renderProblems: (request: ProblemsRequest) => ReactNode;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={state !== null}
      width={440}
      title="검수를 시작할 수 없습니다"
      cancelLabel="닫기"
      onClose={onClose}
      actions={
        state?.refusal.noUrl && (
          <Button
            size="lg"
            variant="primary"
            data-autofocus
            onClick={() => {
              onClose();
              requestFix({ scenarioId: state.scenarioId, spot: "address" });
            }}
          >
            검수 주소 정하기
          </Button>
        )
      }
    >
      {state && (
        <ScrollArea label="시작할 수 없는 이유">
          {state.refusal.noUrl && <p>검수할 주소가 없습니다.</p>}
          {renderProblems({
            projectId: state.projectId,
            scenarioId: state.scenarioId,
            problems: state.refusal.problems,
            onLeave: onClose,
          })}
          <MissingFonts fonts={state.refusal.missingFonts} />
        </ScrollArea>
      )}
    </Dialog>
  );
}

/** 검수를 시작하면서 뜨는 창. 앱에 하나만 둔다. */
export function InspectionDialogs({
  renderPassword,
  renderProblems,
}: {
  renderPassword: (request: PasswordRequest) => ReactNode;
  renderProblems: (request: ProblemsRequest) => ReactNode;
}) {
  const inspection = useInspection();
  const mine = useProjectInspection();
  const contents = useWorkspace(workspaceContents);
  const closed = useFlow((state) => state.closed);
  const state = mine && mine.attempt !== closed ? mine : null;
  const project = contents?.projects.find(
    (item) => item.id === state?.projectId,
  );

  const block = state?.phase === "blocked" ? state.block : null;
  const attempt = state?.attempt;
  const projectId = state?.projectId;
  const scenarioId = state?.scenarioId;
  const goOn = useCallback(() => {
    if (attempt && projectId && scenarioId) {
      resume(attempt, { projectId, scenarioId });
    }
  }, [attempt, projectId, scenarioId]);
  const dismiss = () => {
    if (attempt) close(attempt);
  };

  let password: ReactNode = null;
  if (
    projectId &&
    (block?.reason === "passwordMissing" || block?.reason === "originMismatch")
  ) {
    const role = project?.roles.find((item) => item.id === block.roleId);
    password = renderPassword({
      projectId,
      roleId: block.roleId,
      address: block.url,
      reason: passwordReason(block, role?.name || "이름 없음"),
      onRegistered: goOn,
      onClose: dismiss,
    });
  }

  return (
    <>
      <SaveFailureDialog />
      <ConfirmDialog
        confirming={inspection.phase === "confirming" ? inspection : null}
        onCancel={cancel}
        onRun={() => {
          if (inspection.phase === "confirming") confirm(inspection.attempt);
        }}
      />
      <DownloadDialog
        attempt={block?.reason === "browserMissing" ? (attempt ?? null) : null}
        onReady={goOn}
        onClose={dismiss}
      />
      {password}
      <SecretStoreDialog
        block={block?.reason === "secretStore" ? block : null}
        onRetry={goOn}
        onClose={dismiss}
      />
      <RefusedDialog
        state={state?.phase === "refused" ? state : null}
        renderProblems={renderProblems}
        onClose={dismiss}
      />
    </>
  );
}
