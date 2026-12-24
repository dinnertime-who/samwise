import type { RunPlan } from "../../../shared/inspection";
import { Button, Dialog } from "../../../shared/ui";
import { changeGroups, type StepView, stepViews } from "../model/plan-view";
import { ScrollArea } from "./scroll-area";

const HEADING = "mt-3 mb-1 font-semibold text-xs text-muted-foreground";

function Steps({ steps }: { steps: StepView[] }) {
  return (
    <ol>
      {steps.map((step) => (
        <li key={step.key} className="border-border border-t py-1.5">
          <p className="break-all">
            <span className="font-semibold">{step.title}</span>{" "}
            <span className="text-xs text-muted-foreground">{step.path}</span>
          </p>
          <ul className="pl-3.5">
            {step.expectations.map((text, index) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: 같은 글이 여럿일 수 있다
                key={`e${index}`}
                className="whitespace-pre-wrap break-all"
              >
                <span className="text-muted-foreground">기대 </span>
                {text}
              </li>
            ))}
            {step.actions.map((text, index) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: 같은 글이 여럿일 수 있다
                key={`a${index}`}
                className="whitespace-pre-wrap break-all"
              >
                <span className="text-muted-foreground">행동 </span>
                {text}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function Changes({
  plan,
  previous,
}: {
  plan: RunPlan;
  previous: RunPlan | null;
}) {
  const groups = changeGroups(plan, previous);
  if (!groups) return null;
  return (
    <>
      <h3 className={HEADING}>지난번에 확인한 것과 달라진 것</h3>
      {groups.length === 0 && (
        <p>아래의 전체 행동과 기대 결과를 확인해 주세요.</p>
      )}
      {groups.length > 0 && (
        <ul className="rounded-lg border border-border px-3 py-1.5">
          {groups.map((group) => (
            <li key={group.key} className="py-0.5">
              <p className="font-semibold">{group.title}</p>
              <ul className="pl-3.5">
                {group.lines.map((line, index) => (
                  <li
                    // biome-ignore lint/suspicious/noArrayIndexKey: 같은 글이 여럿일 수 있다
                    key={index}
                    className="whitespace-pre-wrap break-all"
                  >
                    <span className="font-semibold">{line.kind}</span>{" "}
                    {line.subject && (
                      <span className="text-muted-foreground">
                        {line.subject}{" "}
                      </span>
                    )}
                    {line.text}
                    {line.detail && (
                      <span className="block text-xs text-muted-foreground">
                        {line.detail}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** 실행 전 확인. 처음 초점은 '취소'다. */
export function ConfirmDialog({
  confirming,
  onCancel,
  onRun,
}: {
  confirming: { plan: RunPlan; previous: RunPlan | null } | null;
  onCancel: () => void;
  onRun: () => void;
}) {
  const display = confirming?.plan.display;
  return (
    <Dialog
      open={confirming !== null}
      width={440}
      title="실행 전 확인"
      onClose={onCancel}
      actions={
        display && (
          <Button variant="primary" onClick={onRun}>
            {new URL(display.url).host}에서 실행
          </Button>
        )
      }
    >
      {confirming && display && (
        <ScrollArea label="실행할 내용">
          <p className="break-all font-semibold">{display.url}</p>
          <p className="text-xs text-muted-foreground">
            {display.urlFrom === "project"
              ? "프로젝트 주소"
              : "이 시나리오에만 정한 주소"}
          </p>
          <p className="mt-1.5 break-all">
            테스트 계정 {display.accountName ?? "없음"}
          </p>
          <p className="mt-1.5">
            실제 데이터가 바뀔 수 있습니다. localhost 화면도 운영 API에 연결되어
            있으면 바뀝니다.
          </p>
          <Changes plan={confirming.plan} previous={confirming.previous} />
          {display.login && (
            <>
              <h3 className={HEADING}>로그인 준비</h3>
              <Steps steps={stepViews(display.login)} />
            </>
          )}
          <h3 className={HEADING}>전체 행동과 기대 결과</h3>
          <Steps steps={stepViews(display.steps)} />
        </ScrollArea>
      )}
    </Dialog>
  );
}
