import { useState } from "react";
import { connectionName } from "../../../shared/lib/scenario-text.ts";
import {
  Button,
  MenuButton,
  PanelHeader,
  PanelSection,
} from "../../../shared/ui";
import type { Action, Connection, Id } from "../../../shared/ui-spec";
import { connectionIssues } from "../model/graph";
import {
  moveItem,
  newAction,
  removeConnection,
  replaceAt,
  setActions,
} from "../model/operations";
import { inputTypeOf, pageContext } from "../model/targets";
import { ActionRow } from "./action-row";
import { NextStep } from "./next-step";
import { ProblemList, type Reach } from "./problem-list";
import { TargetPicker } from "./target-picker";
import type { Scenario } from "./use-scenario";

/** 선택한 연결의 행동 */
export function ConnectionPanel({
  source,
  line,
  onRemoved,
  ...reach
}: Reach & {
  source: Scenario;
  line: Connection;
  onRemoved: () => void;
}) {
  const { contents, project, scenario, problems, change, nameOn } = source;
  const [picking, setPicking] = useState<number | null>(null);
  const from = scenario.steps.find((step) => step.id === line.from);
  const page = project.pages.find((item) => item.id === from?.pageId);
  const context = page ? pageContext(contents, page, project.id) : null;
  const nameOf = nameOn(from?.pageId ?? "");
  const hasRole = project.roles.some((role) => role.id === scenario.roleId);
  const set = (actions: Action[]) =>
    change(setActions(scenario, line.id, actions));
  const picked = picking === null ? undefined : line.actions[picking];
  const add = (type: Action["type"]) => () =>
    set([...line.actions, newAction(type)]);
  const connected = (id: Id) => reach.onSelect({ type: "connection", id });

  return (
    <>
      <PanelHeader title={connectionName(scenario, project.pages, line.id)} />
      <PanelSection title="행동">
        <ol>
          {line.actions.map((action, index) => (
            <ActionRow
              // biome-ignore lint/suspicious/noArrayIndexKey: 행동에는 id가 없다
              key={index}
              action={action}
              index={index}
              count={line.actions.length}
              targetName={nameOf(action.target)}
              hasRole={hasRole}
              password={inputTypeOf(context, action.target) === "password"}
              onChange={(next) => set(replaceAt(line.actions, index, next))}
              onPick={() => setPicking(index)}
              onMove={(delta) => set(moveItem(line.actions, index, delta))}
              onRemove={() => set(line.actions.filter((_, at) => at !== index))}
            />
          ))}
        </ol>
        <div className="mt-3">
          <MenuButton
            label="행동 추가"
            trigger="add"
            sections={[
              {
                id: "types",
                items: [
                  { id: "click", label: "누르기", onSelect: add("click") },
                  { id: "fill", label: "글자 입력", onSelect: add("fill") },
                ],
              },
            ]}
          >
            행동 추가
          </MenuButton>
        </div>
      </PanelSection>
      <PanelSection>
        <NextStep source={source} from={line.from} onConnected={connected} />
      </PanelSection>
      <ProblemList
        source={source}
        problems={connectionIssues(problems, scenario, line.id)}
        reach={reach}
        here={line.id}
      />
      <PanelSection>
        <Button
          variant="text"
          onClick={() => {
            change(removeConnection(scenario, line.id));
            onRemoved();
          }}
        >
          연결 지우기
        </Button>
      </PanelSection>
      {page && context && picking !== null && picked && (
        <TargetPicker
          title={`${page.name}에서 대상 고르기`}
          context={context}
          {...scenario.viewport}
          kind={picked.type === "fill" ? "input" : "any"}
          current={picked.target}
          onPick={(target) =>
            set(replaceAt(line.actions, picking, { ...picked, target }))
          }
          onClose={() => setPicking(null)}
        />
      )}
    </>
  );
}
