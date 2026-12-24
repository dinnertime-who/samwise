import {
  type ComponentProps,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ScenarioPanel,
  setRole,
  useScenario,
} from "../../../features/edit-scenario";
import { unresolvedText } from "../../../features/edit-spec";
import { ScenarioPlayer } from "../../../features/play-scenario";
import { RoleDialog } from "../../../features/role";
import {
  InspectionButton,
  InspectionStatus,
  useFixSpot,
} from "../../../features/run-inspection";
import { shortAddress } from "../../../shared/lib/address-text.ts";
import { IconButton, Segmented, Truncate } from "../../../shared/ui";
import { type Id, resolveInspectionUrl } from "../../../shared/ui-spec";
import { AppShell } from "../../../widgets/app-shell";
import { recordPlayed } from "../../../widgets/onboarding";
import type { StepSelection } from "../../../widgets/page-flow";
import { BlockedPlay } from "./blocked-play";
import { ScenarioGraph } from "./scenario-graph";

type Shell = Omit<
  ComponentProps<typeof AppShell>,
  "list" | "panel" | "header" | "children"
>;

/** 시나리오 화면에서 보는 것 */
export type ScenarioView = "edit" | "play";

const VIEWS: { value: ScenarioView; label: string }[] = [
  { value: "edit", label: "편집" },
  { value: "play", label: "재생" },
];

/** 선택을 바꾼 뒤 패널의 첫 조작 요소로 초점을 옮겨 달라는 요청 */
function usePanelFocus() {
  const panel = useRef<HTMLDivElement>(null);
  const [request, setRequest] = useState<{ target: string } | null>(null);
  useEffect(() => {
    if (!request) return;
    panel.current?.querySelector<HTMLElement>(request.target)?.focus();
  }, [request]);
  const focusPanel = useCallback(
    (target = "input, button, select") => setRequest({ target }),
    [],
  );
  return { panel, focusPanel };
}

export function ScenarioPage({
  shell,
  projectId,
  scenarioId,
  view,
  onViewChange,
  onBack,
  onOpenPage,
}: {
  shell: Shell;
  projectId: Id;
  scenarioId: Id;
  view: ScenarioView;
  onViewChange: (view: ScenarioView) => void;
  onBack: () => void;
  onOpenPage: (pageId: Id) => void;
}) {
  const source = useScenario(projectId, scenarioId);
  const [selection, setSelection] = useState<StepSelection | null>(null);
  const { panel, focusPanel } = usePanelFocus();
  /** 열린 권한 창. `roleId`가 null이면 새 권한이다. */
  const [roleDialog, setRoleDialog] = useState<{ roleId: Id | null } | null>(
    null,
  );
  useFixSpot(scenarioId, source !== null, (spot) => {
    onViewChange("edit");
    setSelection(spot === "address" ? null : spot);
    focusPanel(
      spot === "address"
        ? '[aria-label="검수 주소"] [tabindex="0"]'
        : undefined,
    );
  });
  if (!source) return <AppShell {...shell}>{null}</AppShell>;
  const { project, scenario } = source;
  const address = resolveInspectionUrl(project, scenario);

  return (
    <AppShell
      {...shell}
      header={
        <>
          <IconButton icon="back" label="페이지 메인으로" onClick={onBack} />
          <h1 className="min-w-0 flex-1 font-semibold text-title">
            <Truncate text={scenario.name || "이름 없음"} />
          </h1>
          <div className="w-36 shrink-0">
            <Segmented
              label="화면"
              value={view}
              options={VIEWS}
              onChange={onViewChange}
            />
          </div>
          <p className="min-w-0 flex-1 text-right text-label leading-tight">
            {address ? (
              <>
                <span className="block truncate font-semibold">
                  {shortAddress(address.url)}
                </span>
                <span className="block text-sub">
                  {address.from === "project"
                    ? "프로젝트 주소"
                    : "이 시나리오에만 정한 주소"}
                </span>
              </>
            ) : (
              <span className="text-sub">검수 주소 없음</span>
            )}
          </p>
          <InspectionStatus
            projectId={projectId}
            scenarioId={scenarioId}
            className="max-w-48"
          />
          <InspectionButton projectId={projectId} scenarioId={scenarioId} />
        </>
      }
      panel={
        view === "edit" && (
          <div ref={panel}>
            <ScenarioPanel
              source={source}
              selection={selection}
              onSelect={(next) => {
                setSelection(next);
                if (next) focusPanel();
              }}
              onOpenPage={onOpenPage}
              onEditRole={(roleId) => setRoleDialog({ roleId })}
            />
          </div>
        )
      }
    >
      {view === "play" && source.problems.length > 0 && (
        <BlockedPlay
          source={source}
          reach={{
            onSelect: (next) => {
              setSelection(next);
              onViewChange("edit");
              focusPanel();
            },
            onOpenPage,
          }}
          onEdit={() => {
            setSelection(null);
            onViewChange("edit");
          }}
        />
      )}
      {view === "play" && source.problems.length === 0 && (
        <ScenarioPlayer
          contents={source.contents}
          project={project}
          scenario={scenario}
          nameOn={source.nameOn}
          unresolvedLabel={unresolvedText}
          onFinished={recordPlayed}
        />
      )}
      {view === "edit" && (
        <ScenarioGraph
          viewKey={`${projectId}|${scenarioId}`}
          source={source}
          selection={selection}
          onSelect={setSelection}
          onOpenStep={(id) => {
            setSelection({ type: "step", id });
            focusPanel();
          }}
        />
      )}
      {view === "edit" && roleDialog && (
        <RoleDialog
          projectId={projectId}
          roleId={roleDialog.roleId}
          address={address?.url ?? null}
          onClose={() => setRoleDialog(null)}
          onSaved={(role) => {
            // 새로 만든 권한만 이 시나리오에 고른다.
            if (roleDialog.roleId === null && scenario.roleId !== role.id) {
              source.change(setRole(scenario, role));
            }
          }}
        />
      )}
    </AppShell>
  );
}
