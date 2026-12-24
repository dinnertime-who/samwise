/** 검수와 다른 조각을 잇는 곳: 창의 조립, 고칠 곳으로 가기, 이동 막기. */
import { useEffect } from "react";
import {
  forgetAllResults,
  forgetResultsExcept,
  inspectingNow,
  inspectionNow,
  subscribeInspection,
  useInspection,
  watchInspection,
} from "../entities/inspection";
import {
  type ChangeLock,
  getWorkspaceState,
  lockChanges,
  notePasswordStatus,
  subscribeWorkspace,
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
import { recordInspected } from "../widgets/onboarding";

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
  keepResultsCurrent();
  subscribeInspection(() => {
    const state = inspectionNow();
    // 통과나 실패로 끝났다.
    if (state.phase === "finished") recordInspected();
    const lock = inspectingNow(state) ? WHILE_INSPECTING : null;
    if (getWorkspaceState().lock !== lock) lockChanges(lock);
    noteStoreFailure(state);
  });
  return watchInspection();
}

/** 옮겨 간 검수. 한 번 실행에 한 번만 옮긴다. */
let followed = "";

/** 검수가 실행되기 시작하면 그 시나리오의 결과를 연다. 그 뒤로는 따라가지 않는다. */
export function useRunningNavigation(
  projectId: Id | null,
  openResults: (scenarioId: Id) => void,
): void {
  const state = useInspection();
  const running = state.phase === "running" ? state : null;
  const attempt = running?.attempt;
  // 시작마다 한 번. 진행이 올 때마다 새 상태가 온다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 위와 같음
  useEffect(() => {
    if (!running || running.attempt === followed) return;
    if (running.projectId !== projectId) return;
    followed = running.attempt;
    openResults(running.scenarioId);
  }, [attempt, projectId]);
}

/** 결과는 연 워크스페이스의 것만 두고, 지운 시나리오의 것은 버린다. */
function keepResultsCurrent(): void {
  let path = "";
  subscribeWorkspace((state) => {
    const session = state.view.phase === "open" ? state.view.session : null;
    if ((session?.path ?? "") !== path) {
      path = session?.path ?? "";
      forgetAllResults();
    }
    if (!session) return;
    // 열지 못한 파일의 시나리오는 지운 것이 아니지만, 다시 열리면 다시 읽는다.
    const alive = [...session.documents.values()].flatMap(({ ref }) =>
      ref.kind === "scenario" ? [`${ref.projectId}|${ref.id}`] : [],
    );
    forgetResultsExcept(new Set(alive));
  });
}

/** 고칠 곳이 있는 화면을 연다. 시나리오 안의 자리를 고르는 일은 그 화면이 한다. */
export function useFixNavigation({
  openScenario,
  openPage,
}: {
  openScenario: (scenarioId: Id) => void;
  /** 열지 못하면 거짓이다. */
  openPage: (pageId: Id) => Promise<boolean>;
}): void {
  const fix = useFixRequest();
  // 요청이 새로 왔을 때만 연다. 여는 함수는 그릴 때마다 새 함수다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: 위와 같음
  useEffect(() => {
    if (!fix) return;
    if (!("pageId" in fix)) {
      openScenario(fix.scenarioId);
      return;
    }
    // 요소를 가리키는 요청은 페이지 편집이 받아 간다.
    if (!fix.path) takeFix(fix);
    openPage(fix.pageId).then((opened) => {
      if (!opened) takeFix(fix);
    });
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
