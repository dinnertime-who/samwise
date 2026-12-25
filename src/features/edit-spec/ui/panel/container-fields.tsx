import {
  Checkbox,
  Field,
  NumberField,
  Segmented,
  Select,
} from "../../../../shared/ui";
import type { ElementOfType } from "../../../../shared/ui-spec";
import type { Direction } from "../../model/stack.ts";
import { PaddingField, type SetProps } from "./box-fields.tsx";

const DIRECTIONS = [
  { value: "none", label: "자유" },
  { value: "vertical", label: "세로" },
  { value: "horizontal", label: "가로" },
] as const;

const ALIGNS = [
  { value: "start", label: "시작" },
  { value: "center", label: "가운데" },
  { value: "end", label: "끝" },
] as const;

const JUSTIFIES = [
  ...ALIGNS,
  { value: "space-between", label: "양끝" },
] as const;

type ContainerProps = ElementOfType<"Container">["props"];

/** 간격, 안쪽 여백, 정렬. 자식을 쌓을 때만 있다. */
function StackFields({ props, set }: { props: ContainerProps; set: SetProps }) {
  const vertical = props.direction === "vertical";
  const along = vertical ? "세로 정렬" : "가로 정렬";
  const across = vertical ? "가로 정렬" : "세로 정렬";
  return (
    <>
      <Field label="간격">
        <NumberField
          label="간격"
          value={props.gap}
          min={0}
          onCommit={(gap) => set({ gap })}
        />
      </Field>
      <PaddingField padding={props.padding} set={set} />
      <Field label={across}>
        <Segmented
          label={across}
          value={props.align}
          options={ALIGNS}
          onChange={(align) => set({ align })}
        />
      </Field>
      <Field label={along}>
        <Select
          label={along}
          value={props.justify}
          options={JUSTIFIES}
          onChange={(justify) => set({ justify })}
        />
      </Field>
    </>
  );
}

/** 자식을 자유롭게 놓을지, 세로나 가로로 쌓을지 */
export function ContainerFields({
  props,
  set,
  onDirection,
}: {
  props: ContainerProps;
  set: SetProps;
  onDirection: (direction: Direction) => void;
}) {
  return (
    <>
      <Field label="배치">
        <Segmented
          label="배치"
          value={props.direction}
          options={DIRECTIONS}
          onChange={onDirection}
        />
      </Field>
      {props.direction !== "none" && <StackFields props={props} set={set} />}
      <Checkbox
        label="밖으로 나간 것 자르기"
        checked={props.clip}
        onChange={(clip) => set({ clip })}
      />
    </>
  );
}
