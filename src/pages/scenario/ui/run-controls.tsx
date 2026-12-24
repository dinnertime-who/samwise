import { InspectionButton } from "../../../features/run-inspection";
import { shortAddress } from "../../../shared/lib/address-text.ts";
import type { Id, resolveInspectionUrl } from "../../../shared/ui-spec";
import { RunStatus } from "./run-status";

/** 편집과 재생 탭의 제목줄 오른쪽. 검수 주소, 지금의 검수, 시작 버튼 */
export function RunControls({
  projectId,
  scenarioId,
  address,
  onShowResult,
}: {
  projectId: Id;
  scenarioId: Id;
  address: ReturnType<typeof resolveInspectionUrl>;
  onShowResult: () => void;
}) {
  return (
    <>
      <p className="min-w-0 text-right text-xs leading-tight">
        {address ? (
          <>
            <span className="block truncate font-semibold">
              {shortAddress(address.url)}
            </span>
            <span className="block truncate text-muted-foreground">
              {address.from === "project"
                ? "프로젝트 주소"
                : "이 시나리오에만 정한 주소"}
            </span>
          </>
        ) : (
          <span className="text-muted-foreground">검수 주소 없음</span>
        )}
      </p>
      <RunStatus
        projectId={projectId}
        scenarioId={scenarioId}
        onShowResult={onShowResult}
      />
      <InspectionButton projectId={projectId} scenarioId={scenarioId} />
    </>
  );
}
