import { ColorField, Field } from "../../../../shared/ui";
import {
  type BaseElement,
  type OverrideField,
  overridableFields,
} from "../../../../shared/ui-spec";
import { fromColorValue, toColorValue } from "../../model/values.ts";
import type { SpecEditor } from "../use-spec-editor.ts";
import { BoxFields } from "./box-fields.tsx";
import { ContainerFields } from "./container-fields.tsx";
import { ContentField } from "./content-field.tsx";
import { SizeField } from "./size-field.tsx";
import { TextStyleFields } from "./text-fields.tsx";

/** 문서가 직접 가진 기본 요소의 값 */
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
  return (
    <>
      {overridableFields(element.type).map((field) => (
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
      {element.type === "Container" && (
        <ContainerFields props={element.props} set={set} />
      )}
      <BoxFields props={element.props} set={set} />
      {element.type !== "Container" && (
        <TextStyleFields props={element.props} set={set} />
      )}
    </>
  );
}
