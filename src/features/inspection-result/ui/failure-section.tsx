/* 동작 실패: 이유, 하려던 행동, 기대한 결과, 실제 주소, 고칠 곳 */
import type { ActionFailure, RunResult } from "../../../shared/inspection";
import { Button, Icon, PanelSection } from "../../../shared/ui";
import type { ElementPath, Id } from "../../../shared/ui-spec";
import { actionLine, failureText } from "../model/reasons.ts";
import { Expectations } from "./expectations.tsx";

export interface FixActions {
  onSetSelector(pageId: Id, path: ElementPath): void;
  onFixExpectations(stepId: Id): void;
}

/** 실패한 행동이 있는 페이지와 고칠 단계. 로그인 준비의 실패면 이 결과에 없다. */
function places(result: RunResult, { at }: ActionFailure) {
  const fromId = at.type === "connection" ? at.fromStepId : at.stepId;
  const toId = at.type === "connection" ? at.toStepId : at.stepId;
  return {
    from: result.pages.find((page) => page.stepId === fromId),
    to: result.pages.find((page) => page.stepId === toId),
  };
}

function FixButton({
  result,
  failure,
  onSetSelector,
  onFixExpectations,
}: { result: RunResult; failure: ActionFailure } & FixActions) {
  const { from, to } = places(result, failure);
  const { reason } = failure;
  if (reason.kind === "targetNotFound" && from) {
    return (
      <Button onClick={() => onSetSelector(from.pageId, reason.path)}>
        선택자 지정
      </Button>
    );
  }
  const expectation =
    reason.kind === "expectationFailed" || reason.kind === "alreadySatisfied";
  if (expectation && to) {
    return (
      <Button onClick={() => onFixExpectations(to.stepId)}>
        기대 결과 고치기
      </Button>
    );
  }
  return null;
}

export function FailureSection({
  result,
  failure,
  ...fix
}: { result: RunResult; failure: ActionFailure } & FixActions) {
  const { from } = places(result, failure);
  const reason = failureText(
    failure,
    failure.login ? [] : from?.screen?.elements,
  );
  return (
    <>
      <PanelSection title={failure.login ? "로그인 준비 실패" : "동작 실패"}>
        <p className="mb-2 flex items-start gap-2 text-actual">
          <Icon name="close" size={14} className="mt-0.5" />
          <span className="min-w-0 break-words">{reason}</span>
        </p>
        {failure.login && (
          <p className="mb-2">
            테스트 계정, 비밀번호, 로그인 시나리오를 확인해 주세요.
          </p>
        )}
        <FixButton result={result} failure={failure} {...fix} />
      </PanelSection>
      {failure.actions.length > 0 && (
        <PanelSection title="하려던 행동">
          <ol className="flex list-inside list-decimal flex-col gap-1">
            {failure.actions.map((action, index) => (
              // 같은 행동을 두 번 할 수 있어 자리로 구분한다.
              // biome-ignore lint/suspicious/noArrayIndexKey: 순서가 바뀌지 않는다
              <li key={index} className="break-words">
                {actionLine(action)}
              </li>
            ))}
          </ol>
        </PanelSection>
      )}
      <PanelSection title="기대한 결과">
        <Expectations items={failure.expectations} />
      </PanelSection>
      <PanelSection title="실제 주소">
        <p className="break-all">{failure.url}</p>
      </PanelSection>
    </>
  );
}
