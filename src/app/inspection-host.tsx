/** 검수와 다른 조각을 잇는 곳: 창의 조립, 고칠 곳으로 가기, 이동 막기. */
import { useEffect } from "react";
import {
  inspectingNow,
  inspectionNow,
  subscribeInspection,
  watchInspection,
} from "../entities/inspection";
import {
  type ChangeLock,
  getWorkspaceState,
  lockChanges,
  notePasswordStatus,
} from "../entities/workspace";
import { RoleDialog } from "../features/role";
import {
  InspectionDialogs,
  type PasswordRequest,
  type ProblemsRequest,
  requestFix,
  takeFix,
  useFixRequest,
} from "../features/run-inspection";
import { RefusedProblems } from "../pages/scenario";
import type { Id } from "../shared/ui-spec";

const WHILE_INSPECTING: ChangeLock = {
  switching: "검수 중에는 바꿀 수 없습니다",
  deleting: "검수 중에는 지울 수 없습니다",
};

/** 보안 저장소를 열지 못해 막히면 시나리오 설정의 비밀번호 상태도 그렇게 적는다. */
function noteStoreFailure(state: ReturnType<typeof inspectionNow>): void {
  if (state.phase !== "blocked" || state.block.reason !== "secretStore") return;
  const { roleId, unavailable, message } = state.block;
  notePasswordStatus(state.projectId, roleId, {
    state: "unavailable",
    reason: unavailable,
    message,
  });
}

/** 앱을 켤 때 한 번. 검수 중에는 프로젝트와 워크스페이스를 바꾸거나 지울 수 없다. */
export function bindInspection(): Promise<void> {
  subscribeInspection(() => {
    const state = inspectionNow();
    const lock = inspectingNow(state) ? WHILE_INSPECTING : null;
    if (getWorkspaceState().lock !== lock) lockChanges(lock);
    noteStoreFailure(state);
  });
  return watchInspection();
}

/** 고칠 곳이 있는 화면을 연다. 시나리오 안의 자리를 고르는 일은 그 화면이 한다. */
export function useFixNavigation({
  openScenario,
  openPage,
}: {
  openScenario: (scenarioId: Id) => void;
  openPage: (pageId: Id) => void;
}): void {
  const fix = useFixRequest();
  // 요청이 새로 왔을 때만 연다. 여는 함수는 그릴 때마다 새 함수다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 위와 같음
  useEffect(() => {
    if (!fix) return;
    if ("pageId" in fix) {
      takeFix(fix);
      openPage(fix.pageId);
    } else openScenario(fix.scenarioId);
  }, [fix]);
}

function renderProblems(request: ProblemsRequest) {
  const { projectId, scenarioId, problems, onLeave } = request;
  return (
    <RefusedProblems
      projectId={projectId}
      scenarioId={scenarioId}
      problems={problems}
      reach={{
        onSelect: (spot) => {
          onLeave();
          requestFix({ scenarioId, spot });
        },
        onOpenPage: (pageId) => {
          onLeave();
          requestFix({ pageId });
        },
      }}
    />
  );
}

/** 검수가 비밀번호 때문에 막히면 권한 창의 비밀번호 자리를 연다. */
function renderPassword(request: PasswordRequest) {
  return (
    <RoleDialog
      projectId={request.projectId}
      roleId={request.roleId}
      address={request.address}
      focus="password"
      reason={request.reason}
      onClose={request.onClose}
      onPasswordRegistered={request.onRegistered}
    />
  );
}

export function InspectionHost() {
  return (
    <InspectionDialogs
      renderPassword={renderPassword}
      renderProblems={renderProblems}
    />
  );
}
