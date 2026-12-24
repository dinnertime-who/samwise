import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { pageName } from "../../../shared/lib/scenario-text.ts";
import { Button, Icon, Segmented } from "../../../shared/ui";
import {
  type ElementPath,
  expandSpec,
  type Id,
  type ProjectContents,
  pageHost,
  type ScenarioDocument,
  type Unresolved,
  type WorkspaceContents,
} from "../../../shared/ui-spec";
import { actionLabel, fillText, frameAt, playbackOf } from "../model/playback";
import { moveFocus } from "./move-focus";
import { PlayScreen } from "./play-screen";

/** 자동 재생에서 행동 하나에 두는 시간 */
const INTERVAL = 1000;

type Mode = "manual" | "auto";

const MODES: { value: Mode; label: string }[] = [
  { value: "manual", label: "수동" },
  { value: "auto", label: "자동" },
];

/**
 * 설계도 위에서 시나리오를 눌러 보거나 자동으로 돌려 본다. 재생을 막는 문제
 * (`findRunProblems`)가 없는 시나리오를 받는다.
 */
export function ScenarioPlayer({
  contents,
  project,
  scenario,
  nameOn,
  unresolvedLabel,
  onFinished,
}: {
  contents: WorkspaceContents;
  project: ProjectContents;
  scenario: ScenarioDocument;
  /** 그 페이지의 요소 이름 */
  nameOn: (pageId: Id) => (path: ElementPath | null) => string;
  unresolvedLabel: (unresolved: Unresolved) => string;
  /** 끝까지 재생했다 */
  onFinished: () => void;
}) {
  const [wanted, setCount] = useState(0);
  const [mode, setMode] = useState<Mode>("manual");
  const restart = useRef<HTMLButtonElement>(null);
  const playback = playbackOf(scenario);
  const { count, total, step, filled, next, done } = frameAt(playback, wanted);
  const current = playback.steps[step];
  const page = project.pages.find((item) => item.id === current?.pageId);
  const expansion = useMemo(
    () => page && expandSpec(contents, pageHost(page, project.id)),
    [contents, page, project.id],
  );
  const accountName =
    project.roles.find((role) => role.id === scenario.roleId)?.accountName ??
    "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: `filled`는 시나리오와 `count`에서 나온다
  const values = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(filled).map(([path, value]) => [
          path,
          fillText(value, accountName),
        ]),
      ),
    [scenario, count, accountName],
  );

  const running = mode === "auto" && count < total;
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setCount(count + 1), INTERVAL);
    return () => clearTimeout(timer);
  }, [running, count]);

  const finished = useRef(onFinished);
  finished.current = onFinished;
  useLayoutEffect(() => {
    if (!done) return;
    finished.current();
    moveFocus(restart.current);
  }, [done]);

  const steps = playback.steps.length;

  // 단계가 하나면 조작할 것이 없어 작업 영역이 초점을 받는다.
  const alone = useCallback((element: HTMLDivElement | null) => {
    if (element && document.activeElement === document.body) {
      element.closest("main")?.focus();
    }
  }, []);

  const label = next && page ? actionLabel(next, nameOn(page.id)) : "";

  return (
    <div ref={steps > 1 ? undefined : alone} className="flex h-full flex-col">
      {steps > 1 && (
        <div className="flex h-12 shrink-0 items-center gap-2 border-border border-b bg-background px-4">
          <div className="w-36 shrink-0">
            <Segmented
              label="재생 방식"
              value={mode}
              options={MODES}
              onChange={setMode}
            />
          </div>
          <Button
            disabledReason={count === 0 ? "처음입니다" : undefined}
            onClick={() => setCount(count - 1)}
          >
            이전
          </Button>
          <Button
            ref={restart}
            onClick={(event) => {
              // 다시 시작하면 누를 곳이 초점을 받는다. 처음이면 누를 곳이 새로 생기지 않는다.
              if (mode === "manual" && count > 0) event.currentTarget.blur();
              setCount(0);
            }}
          >
            처음부터
          </Button>
          <p
            role="status"
            className="ml-auto flex min-w-0 items-center gap-1.5 whitespace-nowrap"
          >
            {done && (
              <>
                <Icon
                  name="check"
                  size={14}
                  className="text-muted-foreground"
                />
                <span className="font-semibold">끝까지 재생함</span>
              </>
            )}
            <span className="text-muted-foreground">
              {step + 1} / {steps} 단계
            </span>
            <span className="truncate">
              {pageName(project.pages, current?.pageId)}
            </span>
          </p>
          <p aria-live="polite" className="sr-only">
            {mode === "auto" ? label : ""}
          </p>
        </div>
      )}
      {current && expansion && (
        <PlayScreen
          pageKey={current.id}
          expansion={expansion}
          values={values}
          viewport={scenario.viewport}
          target={next?.target ?? null}
          label={label}
          step={count}
          unresolvedLabel={unresolvedLabel}
          onPress={mode === "manual" ? () => setCount(count + 1) : undefined}
        />
      )}
    </div>
  );
}
