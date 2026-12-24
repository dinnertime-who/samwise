import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "#kit/input-group";
import { parseHex } from "../lib/color";
import { useDraft } from "../lib/use-draft";
import { IconButton } from "./button";
import { NumberField } from "./number-field";

export type ColorValue = {
  /** `#rrggbb` 소문자 */
  hex: string;
  /** 불투명도 0~100 */
  opacity: number;
};

type ColorFieldProps = {
  label: string;
  /** null 은 '없음' */
  value: ColorValue | null;
  onCommit: (value: ColorValue | null) => void;
  /** 거짓이면 '없음'으로 만들 수 없다. */
  clearable?: boolean;
};

export function ColorField({
  label,
  value,
  onCommit,
  clearable = true,
}: ColorFieldProps) {
  const { inputProps } = useDraft<string | null>({
    value: value?.hex ?? null,
    format: (hex) => hex?.toUpperCase() ?? "",
    parse: (text) => {
      const hex = parseHex(text);
      return hex === null && !clearable ? undefined : hex;
    },
    onCommit: (hex) =>
      onCommit(hex === null ? null : { opacity: value?.opacity ?? 100, hex }),
  });

  return (
    <InputGroup>
      <InputGroupAddon>
        <span
          aria-hidden="true"
          data-none={value ? undefined : ""}
          className="size-4 rounded-sm border border-foreground/15 data-none:border-mark data-none:border-dashed"
          // 사용자가 고른 색이라 테마의 역할 이름이 없다.
          style={
            value
              ? { backgroundColor: value.hex, opacity: value.opacity / 100 }
              : undefined
          }
        />
      </InputGroupAddon>
      <InputGroupInput
        {...inputProps}
        type="text"
        aria-label={`${label} 색`}
        placeholder="없음"
        spellCheck={false}
        className="pr-0!"
      />
      {value && (
        <>
          <NumberField
            grouped
            label={`${label} 불투명도`}
            value={value.opacity}
            min={0}
            max={100}
            onCommit={(opacity) => onCommit({ ...value, opacity })}
            className="w-8 flex-none px-0! text-right"
          />
          <InputGroupAddon align="inline-end" className="gap-0.5 pl-0.5">
            <InputGroupText>%</InputGroupText>
            {clearable && (
              <IconButton
                icon="close"
                label={`${label} 없음`}
                className="size-5"
                onClick={() => onCommit(null)}
              />
            )}
          </InputGroupAddon>
        </>
      )}
    </InputGroup>
  );
}
