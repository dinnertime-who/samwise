import {
  type ComponentProps,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { findOpenable, useWorkspace } from "../../../entities/workspace";
import {
  ScenarioPanel,
  setRole,
  useScenario,
} from "../../../features/edit-scenario";
import { unresolvedText } from "../../../features/edit-spec";
import { ScenarioPlayer } from "../../../features/play-scenario";
import { ProjectSettingsDialog } from "../../../features/project";
import { RoleDialog } from "../../../features/role";
import { useFixSpot } from "../../../features/run-inspection";
import { inOverlay } from "../../../shared/lib/overlay";
import { IconButton, Segmented, Truncate } from "../../../shared/ui";
import { type Id, resolveInspectionUrl } from "../../../shared/ui-spec";
import { AppShell } from "../../../widgets/app-shell";
import { recordPlayed } from "../../../widgets/onboarding";
import type { StepSelection } from "../../../widgets/page-flow";
import { BlockedPlay } from "./blocked-play";
import { useResultsTab } from "./results-tab";
import { RunControls } from "./run-controls";
import { ScenarioGraph } from "./scenario-graph";

type Shell = Omit<
  ComponentProps<typeof AppShell>,
  "list" | "panel" | "header" | "children"
>;

/** 시나리오 화면에서 보는 것 */
export type ScenarioView = "edit" | "play" | "results";

const VIEWS: { value: ScenarioView; label: string }[] = [
  { value: "edit", label: "편집" },
  { value: "play", label: "재생" },
  { value: "results", label: "결과" },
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

/** 패널에서 Esc를 누르면 선택한 단계나 연결로 초점을 돌린다. */
function leavePanel(event: KeyboardEvent, selection: StepSelection | null) {
  // 안쪽의 입력칸이나 메뉴, 창이 쓴 Esc는 넘긴다.
  const taken = event.defaultPrevented || inOverlay(event.target);
  if (event.key !== "Escape" || taken || !selection) return;
  const holder = selection.type === "step" ? "step" : "connection";
  const id = CSS.escape(selection.id);
  document.querySelector<HTMLElement>(`[data-${holder}-id="${id}"]`)?.focus({
    preventScroll: true,
  });
}

/** 프로젝트 주소를 정하는 창 */
function ProjectAddressDialog({
  projectId,
  onClose,
}: {
  projectId: Id;
  onClose: () => void;
}) {
  const project = useWorkspace(({ view }) =>
    view.phase === "open" ? findOpenable(view.session, projectId) : null,
  );
  if (!project) return null;
  return (
    <ProjectSettingsDialog
      project={project}
      focus="address"
      onClose={onClose}
    />
  );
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
  const [addressDialog, setAddressDialog] = useState(false);
  useFixSpot(scenarioId, source !== null, (spot) => {
    onViewChange("edit");
    setSelection(spot === "address" ? null : spot);
    focusPanel(
      spot === "address"
        ? '[aria-label="검수 주소"] [tabindex="0"]'
        : undefined,
    );
  });
  const results = useResultsTab(projectId, scenarioId, {
    active: view === "results",
    source,
  });
  if (!source) return <AppShell {...shell}>{null}</AppShell>;
  const { project, scenario } = source;
  const address = resolveInspectionUrl(project, scenario);

  return (
    <AppShell
      {...shell}
      header={
        // 왼쪽과 오른쪽의 폭이 같아 탭은 글이 길어져도 가운데에 있다.
        <div className="grid w-full grid-cols-[minmax(0,1fr)_13rem_minmax(0,1fr)] items-center gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <IconButton icon="back" label="페이지 메인으로" onClick={onBack} />
            <div className="flex min-w-0 flex-col min-[1200px]:flex-row min-[1200px]:items-center min-[1200px]:gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <h1 className="flex min-w-0 font-semibold text-base">
                  <Truncate text={scenario.name || "이름 없음"} />
                </h1>
                {results.heading}
              </div>
              {results.meta}
            </div>
          </div>
          <Segmented
            label="화면"
            value={view}
            options={VIEWS}
            onChange={onViewChange}
          />
          <div className="flex min-w-0 items-center justify-end gap-2.5">
            {view === "results" ? (
              results.action
            ) : (
              <RunControls
                projectId={projectId}
                scenarioId={scenarioId}
                address={address}
                onShowResult={() => onViewChange("results")}
              />
            )}
          </div>
        </div>
      }
      panel={
        view === "results"
          ? results.panel
          : view === "edit" && (
              // biome-ignore lint/a11y/noStaticElementInteractions: 안의 조작 요소에서 올라온 Esc만 받는다
              <div
                ref={panel}
                onKeyDown={(event) => leavePanel(event, selection)}
              >
                <ScenarioPanel
                  source={source}
                  selection={selection}
                  onSelect={(next) => {
                    setSelection(next);
                    if (next) focusPanel();
                    // 지우면 누른 버튼도 사라진다. 입력칸에 두면 ⌘Z가 지운 것을 되돌리지 못한다.
                    else document.querySelector("main")?.focus();
                  }}
                  onOpenPage={onOpenPage}
                  onEditRole={(roleId) => setRoleDialog({ roleId })}
                  onOpenProject={() => setAddressDialog(true)}
                />
              </div>
            )
      }
    >
      {view === "results" && results.body}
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
      {view === "edit" && addressDialog && (
        <ProjectAddressDialog
          projectId={projectId}
          onClose={() => setAddressDialog(false)}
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
