import { useState } from "react";
import { stepName } from "../../../shared/lib/scenario-text.ts";
import {
  Button,
  IconButton,
  MenuButton,
  PanelHeader,
  PanelSection,
  TextField,
} from "../../../shared/ui";
import type { Expectation, Id, Step } from "../../../shared/ui-spec";
import { stepIssues } from "../model/graph";
import {
  removeStep,
  replaceAt,
  setExpectations,
  setStart,
} from "../model/operations";
import { pageContext } from "../model/targets";
import { NextStep } from "./next-step";
import { ProblemList, type Reach } from "./problem-list";
import { TargetButton } from "./target-button";
import { TargetPicker } from "./target-picker";
import type { Scenario } from "./use-scenario";

const TYPE = { visible: "요소 보임", text: "글자 보임", path: "주소" } as const;

function ExpectationRow({
  item,
  index,
  targetName,
  onChange,
  onPick,
  onRemove,
}: {
  item: Expectation;
  index: number;
  targetName: string;
  onChange: (next: Expectation) => void;
  onPick: () => void;
  onRemove: () => void;
}) {
  return (
    <li className="border-border border-b py-2">
      <div className="flex items-center gap-1">
        <span className="flex-1 font-semibold">{TYPE[item.type]}</span>
        <IconButton icon="close" label="기대 결과 지우기" onClick={onRemove} />
      </div>
      {item.type === "path" ? (
        <p className="break-all text-muted-foreground">{item.path}</p>
      ) : (
        <TargetButton
          of={`${index + 1}번 기대 결과`}
          target={item.target}
          name={targetName}
          onClick={onPick}
        />
      )}
      {item.type === "text" && (
        <TextField
          label="보여야 하는 글자"
          placeholder="보여야 하는 글자"
          value={item.text}
          onCommit={(text) => onChange({ ...item, text })}
          className="mt-1"
        />
      )}
    </li>
  );
}

/** 선택한 단계의 기대 결과, 다음 단계와 지우기 */
export function StepPanel({
  source,
  step,
  onRemoved,
  ...reach
}: Reach & {
  source: Scenario;
  step: Step;
  onRemoved: () => void;
}) {
  const { contents, project, scenario, problems, change, nameOn } = source;
  const [picking, setPicking] = useState<number | null>(null);
  const page = project.pages.find((item) => item.id === step.pageId);
  const nameOf = nameOn(step.pageId);
  const set = (expectations: Expectation[]) =>
    change(setExpectations(scenario, step.id, expectations));
  const update = (index: number, next: Expectation) =>
    set(replaceAt(step.expectations, index, next));
  const picked = picking === null ? undefined : step.expectations[picking];
  const start = step.id === scenario.startStepId;
  const add = (type: "visible" | "text") => () =>
    set([
      ...step.expectations,
      type === "text"
        ? { type, target: null, text: "" }
        : { type, target: null },
    ]);
  const connected = (id: Id) => reach.onSelect({ type: "connection", id });

  return (
    <>
      <PanelHeader title={stepName(scenario, project.pages, step.id)} />
      <PanelSection title="기대 결과">
        <ul>
          {page && (
            <li className="border-border border-b py-2">
              <p className="font-semibold">URL 경로</p>
              <p className="break-all text-muted-foreground">{page.path}</p>
              <p className="text-xs text-muted-foreground">
                도착하면 늘 검사합니다. 경로는 페이지에서 고칩니다.
              </p>
            </li>
          )}
          {step.expectations.map((item, index) => (
            <ExpectationRow
              // biome-ignore lint/suspicious/noArrayIndexKey: 기대 결과에는 id가 없다
              key={index}
              item={item}
              index={index}
              targetName={item.type === "path" ? "" : nameOf(item.target)}
              onChange={(next) => update(index, next)}
              onPick={() => setPicking(index)}
              onRemove={() =>
                set(step.expectations.filter((_, at) => at !== index))
              }
            />
          ))}
        </ul>
        <div className="mt-2">
          <MenuButton
            label="기대 결과 추가"
            trigger="add"
            sections={[
              {
                id: "types",
                items: [
                  {
                    id: "visible",
                    label: "요소 보임",
                    onSelect: add("visible"),
                  },
                  { id: "text", label: "글자 보임", onSelect: add("text") },
                ],
              },
            ]}
          >
            기대 결과 추가
          </MenuButton>
        </div>
      </PanelSection>
      <PanelSection>
        <NextStep source={source} from={step.id} onConnected={connected} />
      </PanelSection>
      <ProblemList
        source={source}
        problems={stepIssues(problems, scenario, step.id)}
        reach={reach}
        here={step.id}
      />
      <PanelSection>
        <div className="flex flex-col items-start gap-2">
          {!start && (
            <Button
              variant="text"
              disabledReason={
                setStart(scenario, step.id)
                  ? undefined
                  : "들어오는 연결을 먼저 지워 주세요"
              }
              onClick={() => {
                const next = setStart(scenario, step.id);
                if (next) change(next);
              }}
            >
              시작 단계로 정하기
            </Button>
          )}
          {page && (
            <Button variant="text" onClick={() => reach.onOpenPage(page.id)}>
              페이지로 가기
            </Button>
          )}
          <Button
            variant="text"
            onClick={() => {
              change(removeStep(scenario, step.id));
              onRemoved();
            }}
          >
            단계 지우기
          </Button>
        </div>
      </PanelSection>
      {page && picking !== null && picked && picked.type !== "path" && (
        <TargetPicker
          title={`${page.name}에서 대상 고르기`}
          context={pageContext(contents, page, project.id)}
          {...scenario.viewport}
          kind="any"
          current={picked.target}
          onPick={(target) => update(picking, { ...picked, target })}
          onClose={() => setPicking(null)}
        />
      )}
    </>
  );
}
