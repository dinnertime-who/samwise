import {
  Button,
  ColorField,
  Field,
  NumberField,
  Select,
} from "../../../../shared/ui";
import type { ElementOfType } from "../../../../shared/ui-spec";
import { fromColorValue, toColorValue } from "../../model/values.ts";
import { IconPicker } from "../icon-picker.tsx";
import type { SetProps } from "./box-fields.tsx";

const STYLES = [
  { value: "solid", label: "실선" },
  { value: "dashed", label: "점선" },
] as const;

function InkField({ color, set }: { color: string; set: SetProps }) {
  return (
    <Field label="색">
      <ColorField
        label="색"
        clearable={false}
        value={toColorValue(color)}
        onCommit={(value) => value && set({ color: fromColorValue(value) })}
      />
    </Field>
  );
}

/** 선의 색, 두께, 모양 */
export function LineFields({
  props,
  set,
}: {
  props: ElementOfType<"Line">["props"];
  set: SetProps;
}) {
  return (
    <>
      <InkField color={props.color} set={set} />
      <Field label="두께, 모양">
        <div className="grid w-full grid-cols-2 gap-1.5">
          <NumberField
            label="선 두께"
            value={props.thickness}
            min={0}
            onCommit={(thickness) => set({ thickness })}
          />
          <Select
            label="선 모양"
            value={props.style}
            options={STYLES}
            onChange={(style) => set({ style })}
          />
        </div>
      </Field>
    </>
  );
}

/** 아이콘의 종류, 색, 선 두께 */
export function IconFields({
  props,
  set,
}: {
  props: ElementOfType<"Icon">["props"];
  set: SetProps;
}) {
  return (
    <>
      <Field label="아이콘">
        <IconPicker label="아이콘 바꾸기" onPick={(icon) => set({ ...icon })}>
          <Button variant="field">{props.name}</Button>
        </IconPicker>
      </Field>
      <InkField color={props.color} set={set} />
      <Field label="선 두께">
        <NumberField
          label="선 두께"
          value={props.strokeWidth}
          min={0}
          onCommit={(strokeWidth) => set({ strokeWidth })}
        />
      </Field>
    </>
  );
}
