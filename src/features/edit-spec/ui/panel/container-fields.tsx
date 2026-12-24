import { Field, NumberField, Segmented, Select } from "../../../../shared/ui";
import type { ElementOfType } from "../../../../shared/ui-spec";
import type { SetProps } from "./box-fields.tsx";

const DIRECTIONS = [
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

/** 쌓는 방향, 간격, 정렬 */
export function ContainerFields({
  props,
  set,
}: {
  props: ElementOfType<"Container">["props"];
  set: SetProps;
}) {
  const vertical = props.direction === "vertical";
  const along = vertical ? "세로 정렬" : "가로 정렬";
  const across = vertical ? "가로 정렬" : "세로 정렬";
  return (
    <>
      <Field label="쌓는 방향">
        <Segmented
          label="쌓는 방향"
          value={props.direction}
          options={DIRECTIONS}
          onChange={(direction) => set({ direction })}
        />
      </Field>
      <Field label="간격">
        <NumberField
          label="간격"
          value={props.gap}
          min={0}
          onCommit={(gap) => set({ gap })}
        />
      </Field>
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
