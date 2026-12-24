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

const INNER = "min-w-0 bg-transparent outline-none";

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
    <div className="flex h-7.5 w-full min-w-0 items-center gap-1 rounded-control border border-field bg-panel pl-1.5 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-ink has-[input:focus-visible]:outline-offset-2">
      <span
        aria-hidden="true"
        className="size-3.5 shrink-0 rounded-inner border border-field"
        // 사용자가 고른 색이라 테마의 역할 이름이 없다.
        style={
          value
            ? { backgroundColor: value.hex, opacity: value.opacity / 100 }
            : undefined
        }
      />
      <input
        {...inputProps}
        type="text"
        aria-label={`${label} 색`}
        placeholder="없음"
        spellCheck={false}
        className={`${INNER} flex-1 placeholder:text-sub`}
      />
      {value && (
        <>
          <NumberField
            label={`${label} 불투명도`}
            value={value.opacity}
            min={0}
            max={100}
            onCommit={(opacity) => onCommit({ ...value, opacity })}
            className={`${INNER} w-6 text-right`}
          />
          <span aria-hidden="true" className="-ml-1.5 text-sub">
            %
          </span>
          {clearable && (
            <IconButton
              icon="close"
              label={`${label} 없음`}
              className="-ml-1 size-5"
              onClick={() => onCommit(null)}
            />
          )}
          {!clearable && <span className="w-1" />}
        </>
      )}
    </div>
  );
}
