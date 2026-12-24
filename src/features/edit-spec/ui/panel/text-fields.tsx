import {
  Checkbox,
  ColorField,
  Field,
  NumberField,
  Segmented,
  Select,
} from "../../../../shared/ui";
import type { ElementOfType } from "../../../../shared/ui-spec";
import { fromColorValue, toColorValue } from "../../model/values.ts";
import type { SetProps } from "./box-fields.tsx";
import { FontField } from "./font-field.tsx";

type TextProps = Omit<ElementOfType<"Text">["props"], "text">;

const WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900];

export const ALIGN_OPTIONS = [
  { value: "left", label: "왼쪽" },
  { value: "center", label: "가운데" },
  { value: "right", label: "오른쪽" },
] as const;

const OVERFLOWS = [
  { value: "wrap", label: "줄 바꿈" },
  { value: "ellipsis", label: "말줄임(…)" },
  { value: "clip", label: "자르기" },
] as const;

/** 텍스트, 버튼, 입력창의 글자 모양 */
export function TextStyleFields({
  props,
  set,
}: {
  props: TextProps;
  set: SetProps;
}) {
  const weights = [...new Set([...WEIGHTS, props.fontWeight])].sort(
    (a, b) => a - b,
  );
  return (
    <>
      <FontField
        value={props.fontFamily}
        onChange={(fontFamily) => set({ fontFamily })}
      />
      <Field label="크기, 굵기">
        <div className="grid w-full grid-cols-2 gap-1.5">
          <NumberField
            label="크기"
            value={props.fontSize}
            min={1}
            onCommit={(fontSize) => set({ fontSize })}
          />
          <Select
            label="굵기"
            value={String(props.fontWeight)}
            options={weights.map((w) => ({ value: `${w}`, label: `${w}` }))}
            onChange={(weight) => set({ fontWeight: Number(weight) })}
          />
        </div>
      </Field>
      <Field label="글자색">
        <ColorField
          label="글자색"
          clearable={false}
          value={toColorValue(props.color)}
          onCommit={(value) => value && set({ color: fromColorValue(value) })}
        />
      </Field>
      <Field label="글자 정렬">
        <Segmented
          label="글자 정렬"
          value={props.textAlign}
          options={ALIGN_OPTIONS}
          onChange={(textAlign) => set({ textAlign })}
        />
      </Field>
      <Field label="줄 높이">
        <NumberField
          label="줄 높이"
          value={props.lineHeight}
          min={0.1}
          onCommit={(lineHeight) => set({ lineHeight })}
        />
      </Field>
      <Field label="글자 간격">
        <NumberField
          label="글자 간격"
          value={props.letterSpacing}
          onCommit={(letterSpacing) => set({ letterSpacing })}
        />
      </Field>
      <Field label="넘칠 때">
        <Select
          label="넘칠 때"
          value={props.overflow}
          options={OVERFLOWS}
          onChange={(overflow) => set({ overflow })}
        />
      </Field>
      <Checkbox
        label="밑줄"
        checked={props.underline}
        onChange={(underline) => set({ underline })}
      />
    </>
  );
}
