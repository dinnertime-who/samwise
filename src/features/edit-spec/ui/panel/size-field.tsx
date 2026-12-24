import { Field, NumberField, Segmented } from "../../../../shared/ui";
import type { Size } from "../../../../shared/ui-spec";

const MODES = [
  { value: "hug", label: "내용" },
  { value: "fill", label: "채우기" },
  { value: "fixed", label: "고정" },
] as const;

/**
 * 정수로 올린다. 내리면 내용에 딱 맞던 글자의 줄이 바뀐다. 화면 비율로 나눌 때 생기는 아주
 * 작은 오차는 올리지 않는다.
 */
const wholePx = (measured: number) => Math.ceil(measured - 0.01);

export function SizeField({
  label,
  value,
  measured,
  onChange,
  changed,
}: {
  label: string;
  value: Size;
  /** 지금 그려진 크기. '고정'으로 바꿀 때의 처음 값이다. */
  measured: () => number | undefined;
  onChange: (value: Size) => void;
  changed?: boolean;
}) {
  return (
    <>
      <Field label={label} changed={changed}>
        <Segmented
          label={label}
          value={value.mode}
          options={MODES}
          onChange={(mode) =>
            onChange(
              mode === "fixed"
                ? { mode, value: wholePx(measured() ?? 100) }
                : { mode },
            )
          }
        />
      </Field>
      {value.mode === "fixed" && (
        <Field label="">
          <NumberField
            label={`${label} 값`}
            value={value.value}
            min={0}
            onCommit={(next) => onChange({ mode: "fixed", value: next })}
          />
        </Field>
      )}
    </>
  );
}
