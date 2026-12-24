/** 검수와 다른 조각을 잇는 곳: 창의 조립, 고칠 곳으로 가기, 이동 막기. */
import { useEffect } from "react";
import {
  inspectingNow,
  inspectionNow,
  subscribeInspection,
  watchInspection,
} from "../entities/inspection";
import { blockSwitching, getWorkspaceState } from "../entities/workspace";
import {
  InspectionDialogs,
  type PasswordRequest,
  type ProblemsRequest,
  requestFix,
  takeFix,
  useFixRequest,
} from "../features/run-inspection";
import { RefusedProblems } from "../pages/scenario";
import { Dialog } from "../shared/ui";
import type { Id } from "../shared/ui-spec";

/** 앱을 켤 때 한 번. 검수 중에는 프로젝트와 워크스페이스를 바꾸거나 지울 수 없다. */
export function bindInspection(): Promise<void> {
  subscribeInspection(() => {
    const reason = inspectingNow(inspectionNow())
      ? "검수 중에는 바꿀 수 없습니다"
      : null;
    if (getWorkspaceState().switchBlock !== reason) blockSwitching(reason);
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

/** 권한 창이 들어올 자리. 비밀번호를 등록해야 하는 이유만 알린다. */
function renderPassword({ reason, onClose }: PasswordRequest) {
  return (
    <Dialog
      open
      width={440}
      title="비밀번호를 등록해 주세요"
      cancelLabel="닫기"
      onClose={onClose}
    >
      <p className="break-all">{reason}</p>
      <p className="mt-1">권한 고치기에서 등록해 주세요.</p>
    </Dialog>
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
