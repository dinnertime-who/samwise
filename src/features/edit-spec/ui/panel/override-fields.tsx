import { useMemo, useRef } from "react";
import { Button } from "../../../../shared/ui";
import {
  type BaseElement,
  type ElementPath,
  expandSpec,
  type Override,
  type OverrideField,
  overridableFields,
  type Size,
} from "../../../../shared/ui-spec";
import type { SpecEditor } from "../use-spec-editor.ts";
import { ContentField, INPUT_TYPES } from "./content-field.tsx";
import { SizeField } from "./size-field.tsx";

/** 이 문서가 바꾼 것을 뺐을 때의 요소. 사이의 묶음이 바꾼 값은 남는다. */
export function useOriginal(
  editor: SpecEditor,
  key: ElementPath,
): (path: ElementPath) => BaseElement | undefined {
  const { document, host, library } = editor;
  const expansion = useMemo(() => {
    const element = document.spec.elements[key];
    if (element?.type !== "Component") return null;
    const props = {
      ...element.props,
      width: null,
      height: null,
      overrides: {},
    };
    const elements = {
      ...document.spec.elements,
      [key]: { ...element, props },
    };
    const spec = { ...document.spec, elements };
    return expandSpec(library, { ...host, spec });
  }, [document, host, library, key]);
  return (path) => expansion?.spec.elements[path];
}

function Original({ text, onReset }: { text: string; onReset: () => void }) {
  return (
    <div className="mb-2.5 ml-18 flex justify-between gap-2 text-xs text-muted-foreground">
      <span className="min-w-0 break-all">원본은 {text}</span>
      <Button variant="text" icon="undo" onClick={onReset}>
        원본 값으로
      </Button>
    </div>
  );
}

function shown(field: OverrideField, value: string): string {
  const type = INPUT_TYPES.find((option) => option.value === value);
  return field === "inputType" && type ? `'${type.label}'` : `'${value}'`;
}

function OverrideRow({
  editor,
  field,
  value,
  original,
  changed,
}: {
  editor: SpecEditor;
  field: OverrideField;
  value: string;
  original: string;
  changed: boolean;
}) {
  /** 고치기 전부터 바꾼 값이었는지. 아니면 원본과 같게 치면 바꾼 값을 만들지 않는다. */
  const before = useRef(changed);
  const key = `override:${editor.selected}:${field}`;
  const set = (next: string | undefined, coalesceKey?: string) =>
    editor.setOverride(
      field,
      next as Override[typeof field] | undefined,
      coalesceKey,
    );
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: 안의 칸이 받는 초점을 본다
    <div
      onFocus={() => {
        before.current = changed;
      }}
    >
      <ContentField
        field={field}
        value={value}
        changed={changed}
        onChange={(next) =>
          set(next === original && !before.current ? undefined : next, key)
        }
        onDone={editor.endTyping}
      />
      {changed && (
        <Original
          text={shown(field, original)}
          onReset={() => set(undefined)}
        />
      )}
    </div>
  );
}

/** 글자, 라벨, 안내 글자, 종류 가운데 놓은 자리에서 바꿀 수 있는 것 */
export function OverrideRows({
  editor,
  path,
  relative,
  original,
}: {
  editor: SpecEditor;
  path: ElementPath;
  relative: ElementPath;
  original: BaseElement | undefined;
}) {
  const element = editor.expansion.spec.elements[path];
  const { target } = editor;
  if (!(element && target && target.type !== "own")) return null;
  const placement = editor.document.spec.elements[target.key];
  if (placement?.type !== "Component") return null;
  const override = placement.props.overrides[relative];
  const values = element.props as unknown as Record<OverrideField, string>;
  const originals = original?.props as unknown as
    | Record<OverrideField, string>
    | undefined;
  return overridableFields(element.type).map((field) => (
    <OverrideRow
      key={field}
      editor={editor}
      field={field}
      value={values[field]}
      original={originals?.[field] ?? values[field]}
      changed={override?.[field] !== undefined}
    />
  ));
}

const DIMENSION = { width: "너비", height: "높이" } as const;

/** 놓은 자리에서 정하는 너비나 높이 */
export function SizeOverride({
  editor,
  path,
  dimension,
  original,
}: {
  editor: SpecEditor;
  path: ElementPath;
  dimension: "width" | "height";
  original: Size | undefined;
}) {
  const { target } = editor;
  const element = editor.expansion.spec.elements[path];
  if (!(element && target?.type === "placement")) return null;
  const changed = target.element.props[dimension] !== null;
  return (
    <>
      <SizeField
        label={DIMENSION[dimension]}
        value={element.props[dimension]}
        changed={changed}
        measured={() => editor.boxes.current(path)?.[dimension]}
        onChange={(size) => editor.setPlacedSize({ [dimension]: size })}
      />
      {changed && original && (
        <Original
          text={
            original.mode === "fixed"
              ? `${original.value}`
              : { fill: "'채우기'", hug: "'내용'" }[original.mode]
          }
          onReset={() => editor.setPlacedSize({ [dimension]: null })}
        />
      )}
    </>
  );
}
