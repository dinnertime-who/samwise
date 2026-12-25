import {
  ColorField,
  Field,
  NumberField,
  PanelSection,
} from "../../../../shared/ui";
import {
  type BaseElement,
  isPainted,
  isTextual,
  type OverrideField,
  overridableFields,
} from "../../../../shared/ui-spec";
import { isFree } from "../../model/operations.ts";
import { parentPath } from "../../model/target.ts";
import { fromColorValue, toColorValue } from "../../model/values.ts";
import { commandsFor } from "../commands.ts";
import type { SpecEditor } from "../use-spec-editor.ts";
import { LookFields, PaddingField } from "./box-fields.tsx";
import { ContainerFields } from "./container-fields.tsx";
import { ContentField } from "./content-field.tsx";
import { PositionSection } from "./position-section.tsx";
import { IconFields, LineFields } from "./shape-fields.tsx";
import { SizeField } from "./size-field.tsx";
import { TextStyleFields } from "./text-fields.tsx";

/** 그 자리에서 뜻이 있는 크기 규칙 */
function sizeModes(editor: SpecEditor, element: BaseElement) {
  const parent =
    editor.selected && parentPath(editor.expansion, editor.selected);
  const floating = (parent && isFree(editor, parent)) || element.props.absolute;
  const hugs =
    isTextual(element) ||
    (element.type === "Container" && element.props.direction !== "none");
  return [
    ...(hugs ? ["hug" as const] : []),
    ...(floating ? [] : ["fill" as const]),
    "fixed" as const,
  ];
}

/** 문서가 직접 가진 기본 요소의 값. 내용, 크기, 안쪽 배치, 모양, 글자 모양으로 나눈다. */
export function ElementValues({
  editor,
  element,
}: {
  editor: SpecEditor;
  element: BaseElement;
}) {
  const path = editor.selected ?? "";
  const set = (props: Record<string, unknown>) => editor.setProps(props);
  const measured = (dimension: "width" | "height") => () =>
    editor.boxes.current(path)?.[dimension];
  const content = element.props as unknown as Record<OverrideField, string>;
  const fields = overridableFields(element.type);
  const modes = sizeModes(editor, element);
  return (
    <>
      {fields.length > 0 && (
        <PanelSection>
          {fields.map((field) => (
            <ContentField
              key={field}
              field={field}
              value={content[field]}
              onChange={(value) =>
                editor.setProps({ [field]: value }, `props:${path}:${field}`)
              }
              onDone={editor.endTyping}
            />
          ))}
          {element.type === "Input" && (
            <Field label="안내 색">
              <ColorField
                label="안내 색"
                clearable={false}
                value={toColorValue(element.props.placeholderColor)}
                onCommit={(value) =>
                  value && set({ placeholderColor: fromColorValue(value) })
                }
              />
            </Field>
          )}
        </PanelSection>
      )}
      <PositionSection editor={editor} />
      <PanelSection title="크기">
        <SizeField
          label="너비"
          value={element.props.width}
          measured={measured("width")}
          modes={modes}
          onChange={(width) => set({ width })}
        />
        <SizeField
          label="높이"
          value={element.props.height}
          measured={measured("height")}
          modes={modes}
          onChange={(height) => set({ height })}
        />
        {isTextual(element) && (
          <PaddingField padding={element.props.padding} set={set} />
        )}
      </PanelSection>
      {element.type === "Container" && (
        <PanelSection title="안쪽 배치">
          <ContainerFields
            props={element.props}
            set={set}
            onDirection={(direction) => {
              const commands = commandsFor(editor);
              if (direction === "none") commands.unstack();
              else commands.stack(direction);
            }}
          />
        </PanelSection>
      )}
      <PanelSection title="모양">
        <Field label="불투명도">
          <NumberField
            label="불투명도"
            value={Math.round(element.props.opacity * 100)}
            min={0}
            max={100}
            onCommit={(percent) => set({ opacity: percent / 100 })}
          />
        </Field>
        {isPainted(element) && <LookFields props={element.props} set={set} />}
        {element.type === "Line" && (
          <LineFields props={element.props} set={set} />
        )}
        {element.type === "Icon" && (
          <IconFields props={element.props} set={set} />
        )}
      </PanelSection>
      {isTextual(element) && (
        <PanelSection title="글자 모양">
          <TextStyleFields props={element.props} set={set} />
        </PanelSection>
      )}
    </>
  );
}
