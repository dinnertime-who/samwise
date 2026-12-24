/*
 * 시나리오 화면의 결과 탭. 검수 중에는 위에 진행을, 아래에 지난 결과를 보인다.
 */
import { type ReactNode, useEffect } from "react";
import type { ReadResult, RunList } from "../../../entities/inspection";
import type { Scenario } from "../../../features/edit-scenario";
import {
  ResultPanel,
  ResultView,
  timeText,
  verdictSummary,
} from "../../../features/inspection-result";
import { InspectionButton } from "../../../features/run-inspection";
import { shortAddress } from "../../../shared/lib/address-text.ts";
import {
  EmptyState,
  MenuButton,
  type MenuSection,
  Truncate,
} from "../../../shared/ui";
import type { Id } from "../../../shared/ui-spec";
import { fixActions } from "./fix-actions";
import { Progressing, type Running } from "./progressing";
import { useOwnInspection } from "./use-own-inspection";
import { useViewedRun, type ViewedRun } from "./use-viewed-run";
import { VerdictMark } from "./verdict-mark";

/** 읽지 못한 것의 이유 */
function failureOf(read: ReadResult | RunList | undefined): string | null {
  return read?.state === "failed" ? read.reason : null;
}

/** 결과 위에 알리는 지금의 검수 */
function noticeOf(
  state: ReturnType<typeof useOwnInspection>,
  hasPartial: boolean,
): ReactNode {
  if (state?.phase === "preparing" || state?.phase === "confirming") {
    return "검수 준비 중";
  }
  if (state?.phase === "interrupted") {
    return (
      <>
        <span className="font-semibold">검수 중단됨.</span> {state.reason}
      </>
    );
  }
  if (state?.phase === "canceled" && !hasPartial) {
    return (
      <>
        <span className="font-semibold">취소함.</span> 끝난 페이지가 없습니다.
        이미 실행한 행동은 되돌리지 않습니다.
      </>
    );
  }
  return null;
}

/** 창이 닫히거나 화면이 옮겨 와 초점을 잃었으면 검수 버튼에 둔다. */
function useRunFocus(active: boolean, phase: string | undefined) {
  useEffect(() => {
    if (!(active && phase)) return;
    const timer = setTimeout(() => {
      if (document.activeElement !== document.body) return;
      document.querySelector<HTMLElement>("[data-run-action]")?.focus();
    });
    return () => clearTimeout(timer);
  }, [active, phase]);
}

/** 시각을 누르면 고르는 목록 */
function runSections(view: ViewedRun, now: number): MenuSection[] {
  const { runs, results, picked, canceled, pick } = view;
  const recent = (runs ?? []).map((run) => {
    const read = results[run.id];
    let hint = "";
    if (read?.state === "failed") hint = "읽지 못함";
    else if (read) hint = verdictSummary(read.result).label;
    return {
      id: run.id,
      label: timeText(run.finishedAt, now),
      hint,
      checked: run.id === picked,
      onSelect: () => pick(run.id),
    };
  });
  const sections = [{ id: "recent", title: "최근 5회", items: recent }];
  if (canceled?.state !== "ready") return sections;
  const item = {
    id: canceled.attempt,
    label: timeText(canceled.result.finishedAt, now),
    hint: "취소함",
    checked: canceled.attempt === picked,
    onSelect: () => pick(canceled.attempt),
  };
  return [
    ...sections,
    { id: "canceled", title: "방금 취소한 검수", items: [item] },
  ];
}

/** 판정과 시각 */
function Heading({ view }: { view: ViewedRun }) {
  const { result, runs, picked } = view;
  const now = Date.now();
  const verdict = result && verdictSummary(result);
  const time =
    result?.finishedAt ?? runs?.find((run) => run.id === picked)?.finishedAt;
  return (
    <>
      {verdict && <VerdictMark verdict={verdict} />}
      {verdict?.state === "passed" && verdict.note && (
        <span className="flex min-w-0 text-xs text-muted-foreground">
          <Truncate text={verdict.note} />
        </span>
      )}
      {time !== undefined && (
        <span className="shrink-0">
          <MenuButton label="최근 검수" sections={runSections(view, now)}>
            <span className="whitespace-nowrap">{timeText(time, now)}</span>
          </MenuButton>
        </span>
      )}
    </>
  );
}

/** 주소와 '검수 후 바뀜'. 창이 좁으면 둘째 줄이다. */
function Meta({ view }: { view: ViewedRun }) {
  const { result, changed } = view;
  if (!result) return null;
  return (
    <div className="flex min-w-0 shrink-0 items-center gap-2.5 text-xs">
      <span className="flex min-w-0 max-w-40 text-muted-foreground">
        <Truncate text={shortAddress(result.url)} />
      </span>
      {changed && <span className="shrink-0 font-semibold">검수 후 바뀜</span>}
    </div>
  );
}

/** 작업 영역: 결과, 진행, 아직 검수하지 않음 */
function Content({
  view,
  running,
  positions,
  start,
}: {
  view: ViewedRun;
  running: Running | null;
  positions: Record<Id, number>;
  start: ReactNode;
}) {
  const { list, runs, shown, result, selection, select } = view;
  const graph = running && (
    <Progressing
      state={running}
      positions={positions}
      selected={selection?.stepId ?? null}
      onSelect={(stepId) => {
        if (result?.pages.some((page) => page.stepId === stepId)) {
          select({ stepId, path: null });
        }
      }}
    />
  );
  if (result && selection && shown?.state === "ready") {
    return (
      <ResultView
        key={view.picked}
        result={result}
        imageBase={shown.imageBase}
        positions={positions}
        selection={selection}
        onSelectionChange={select}
        graph={graph ?? undefined}
        caption={running ? "지난 결과" : undefined}
        stale={view.changed}
      />
    );
  }
  if (graph) {
    return (
      <>
        {graph}
        <p className="m-auto p-4 text-muted-foreground">
          검수가 끝나면 여기에 결과가 나옵니다.
        </p>
      </>
    );
  }
  const failure = failureOf(shown) ?? failureOf(list);
  if (failure) {
    return (
      <p className="m-auto max-w-100 break-words p-4 text-center">{failure}</p>
    );
  }
  if (!runs || view.hasRun) return null;
  return (
    <div className="m-auto">
      <EmptyState description="아직 검수하지 않음" action={start} />
    </div>
  );
}

export interface ResultsTab {
  /** 제목줄의 이름 뒤 */
  heading: ReactNode;
  /** 이름 뒤의 둘째 묶음 */
  meta: ReactNode;
  /** 제목줄의 오른쪽 */
  action: ReactNode;
  panel: ReactNode;
  body: ReactNode;
}

/** `active`가 거짓이면 결과를 읽지 않는다. */
export function useResultsTab(
  projectId: Id,
  scenarioId: Id,
  { active, source }: { active: boolean; source: Scenario | null },
): ResultsTab {
  const state = useOwnInspection(projectId, scenarioId);
  const view = useViewedRun(projectId, scenarioId, active);
  useRunFocus(active, state?.phase);
  if (!(active && source)) {
    return { heading: null, meta: null, action: null, panel: null, body: null };
  }

  const { result, selection, hasRun } = view;
  const running = state?.phase === "running" ? state : null;
  const busy =
    running !== null ||
    state?.phase === "preparing" ||
    state?.phase === "confirming";
  const start = (
    <InspectionButton
      projectId={projectId}
      scenarioId={scenarioId}
      again={hasRun}
    />
  );
  const positions = Object.fromEntries(
    source.scenario.steps.map((step) => [step.id, step.position.y]),
  );
  const notice = noticeOf(state, view.canceled !== null);

  return {
    heading: running ? (
      <span className="shrink-0 text-muted-foreground">검수 중</span>
    ) : (
      <Heading view={view} />
    ),
    meta: running ? null : <Meta view={view} />,
    action: busy || hasRun ? start : null,
    panel: result && selection && (
      <div
        key={view.picked}
        className={view.changed ? "stale-result min-h-full" : ""}
      >
        <ResultPanel
          result={result}
          selection={selection}
          onSelectionChange={view.select}
          {...fixActions(source)}
        />
      </div>
    ),
    body: (
      <div className="flex h-full min-h-0 flex-col">
        {notice && (
          <p
            role="status"
            className="shrink-0 break-words border-border border-b bg-background px-4 py-2"
          >
            {notice}
          </p>
        )}
        <div className="flex min-h-0 flex-1 flex-col">
          <Content
            view={view}
            running={running}
            positions={positions}
            start={busy ? undefined : start}
          />
        </div>
      </div>
    ),
  };
}
