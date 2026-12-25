import type { ReactNode } from "react";
import type { SpecRef } from "../../../shared/api";
import { Button, LiveTextField, PanelSection } from "../../../shared/ui";
import { defaultName, elementLabel, unresolvedText } from "../lib/labels.ts";
import type { Target } from "../model/types.ts";
import { ElementValues } from "./panel/element-values.tsx";
import { ManySection } from "./panel/many-section.tsx";
import { PlacedSections } from "./panel/placed-sections.tsx";
import { StaleSection } from "./panel/stale-section.tsx";
import type { SpecEditor } from "./use-spec-editor.ts";

/** 요소 이름을 고치는 맨 위 줄. 안쪽 요소의 이름은 원본에서 정한다. */
function Header({
  editor,
  target,
  onOpenSource,
}: {
  editor: SpecEditor;
  target: Target;
  onOpenSource: (ref: SpecRef) => void;
}) {
  const component = target.type === "own" ? null : target.component;
  const label = elementLabel(editor, target.path, target);
  return (
    <div className="flex h-11 shrink-0 items-center justify-between gap-2 px-4">
      {target.type === "inner" ? (
        <h2 className="truncate font-semibold text-base">{label}</h2>
      ) : (
        <LiveTextField
          label="요소 이름"
          value={editor.document.elementNames[target.key] ?? ""}
          placeholder={defaultName(editor, target.path, target)}
          onType={(name) => editor.rename(name, `name:${target.path}`)}
          onDone={editor.endTyping}
          className="-ml-2.5 border-transparent font-semibold placeholder:text-foreground hover:border-input md:text-base"
        />
      )}
      {component && (
        <Button
          variant="text"
          onClick={() =>
            onOpenSource({
              kind: "component",
              projectId: component.owner,
              id: component.document.id,
            })
          }
        >
          원본 열기
        </Button>
      )}
    </div>
  );
}

/** 선택한 요소의 값 */
export function ElementPanel({
  editor,
  onOpenSource,
  header = true,
  children,
}: {
  editor: SpecEditor;
  onOpenSource: (ref: SpecRef) => void;
  /** 거짓이면 이름 줄 없이 값 구역부터 그린다. */
  header?: boolean;
  /** 페이지의 요소별 설정이 들어갈 구역 */
  children?: ReactNode;
}) {
  const { target, expansion } = editor;
  if (editor.selection.length > 1) return <ManySection editor={editor} />;
  if (!target) return null;
  const problems = expansion.unresolved.filter(
    ({ path }) => path === target.path,
  );
  return (
    <div key={`${editor.document.id}:${target.path}`}>
      {header && (
        <Header editor={editor} target={target} onOpenSource={onOpenSource} />
      )}
      {problems.length > 0 && (
        <PanelSection title="그리지 못했습니다">
          {problems.map((problem) => (
            <p key={problem.reason} className="break-all text-actual">
              {unresolvedText(problem)}
            </p>
          ))}
        </PanelSection>
      )}
      {target.type === "own" ? (
        <ElementValues editor={editor} element={target.element} />
      ) : (
        <PlacedSections editor={editor} target={target} />
      )}
      <StaleSection editor={editor} />
      {children}
    </div>
  );
}
