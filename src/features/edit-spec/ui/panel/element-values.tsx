import { ColorField, Field, PanelSection } from "../../../../shared/ui";
import {
  type BaseElement,
  type OverrideField,
  overridableFields,
} from "../../../../shared/ui-spec";
import { fromColorValue, toColorValue } from "../../model/values.ts";
import type { SpecEditor } from "../use-spec-editor.ts";
import { LookFields, PaddingField } from "./box-fields.tsx";
import { ContainerFields } from "./container-fields.tsx";
import { ContentField } from "./content-field.tsx";
import { SizeField } from "./size-field.tsx";
import { TextStyleFields } from "./text-fields.tsx";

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
    editor.sizes.current(path)?.[dimension];
  const content = element.props as unknown as Record<OverrideField, string>;
  const fields = overridableFields(element.type);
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
      <PanelSection title="크기">
        <SizeField
          label="너비"
          value={element.props.width}
          measured={measured("width")}
          onChange={(width) => set({ width })}
        />
        <SizeField
          label="높이"
          value={element.props.height}
          measured={measured("height")}
          onChange={(height) => set({ height })}
        />
        <PaddingField props={element.props} set={set} />
      </PanelSection>
      {element.type === "Container" && (
        <PanelSection title="안쪽 배치">
          <ContainerFields props={element.props} set={set} />
        </PanelSection>
      )}
      <PanelSection title="모양">
        <LookFields props={element.props} set={set} />
      </PanelSection>
      {element.type !== "Container" && (
        <PanelSection title="글자 모양">
          <TextStyleFields props={element.props} set={set} />
        </PanelSection>
      )}
    </>
  );
}
