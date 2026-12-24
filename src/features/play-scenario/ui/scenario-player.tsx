import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { pageName } from "../../../shared/lib/scenario-text.ts";
import { Button, Icon, Segmented } from "../../../shared/ui";
import { expandSpec, pageHost } from "../../../shared/ui-spec";
import { ProblemList, type Reach, type Scenario } from "../../edit-scenario";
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

/** 재생할 수 없는 이유와 고칠 곳 */
function Blocked({
  source,
  reach,
  onEdit,
}: {
  source: Scenario;
  reach: Reach;
  onEdit: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    moveFocus(box.current?.querySelector("button"));
  }, []);
  return (
    <div className="flex min-h-full p-6">
      <div
        ref={box}
        className="m-auto w-full max-w-100 rounded-box border border-line bg-panel pb-3 [&>section]:border-t-0"
      >
        <ProblemList source={source} problems={source.problems} reach={reach} />
        <div className="px-4">
          <Button onClick={onEdit}>편집으로 가기</Button>
        </div>
      </div>
    </div>
  );
}

function Player({
  source,
  onFinished,
}: {
  source: Scenario;
  onFinished: () => void;
}) {
  const { contents, project, scenario, nameOn } = source;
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

  const label = next && page ? actionLabel(next, nameOn(page.id)) : "";
  const steps = playback.steps.length;

  return (
    <div className="flex h-full flex-col">
      {steps > 1 && (
        <div className="flex h-12 shrink-0 items-center gap-2 border-line border-b bg-panel px-4">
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
              // 다시 시작하면 누를 곳이 초점을 받는다.
              if (mode === "manual") event.currentTarget.blur();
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
                <Icon name="check" size={14} className="text-sub" />
                <span className="font-semibold">끝까지 재생함</span>
              </>
            )}
            <span className="text-sub">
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
          onPress={mode === "manual" ? () => setCount(count + 1) : undefined}
        />
      )}
    </div>
  );
}

/** 설계도 위에서 시나리오를 눌러 보거나 자동으로 돌려 본다. */
export function ScenarioPlayer({
  source,
  reach,
  onEdit,
  onFinished,
}: {
  source: Scenario;
  /** 막힌 시나리오에서 고칠 곳으로 간다 */
  reach: Reach;
  onEdit: () => void;
  /** 끝까지 재생했다 */
  onFinished: () => void;
}) {
  if (source.problems.length > 0) {
    return <Blocked source={source} reach={reach} onEdit={onEdit} />;
  }
  return <Player source={source} onFinished={onFinished} />;
}
