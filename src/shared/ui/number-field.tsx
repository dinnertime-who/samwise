import type { KeyboardEvent } from "react";
import { parseNumber, type Range, stepNumber } from "../lib/number-input";
import { useDraft } from "../lib/use-draft";
import { CONTROL } from "./control";

type NumberFieldProps = Range & {
  label: string;
  /** null 이면 빈칸 */
  value: number | null;
  onCommit: (value: number) => void;
  disabled?: boolean;
  /** 주면 입력칸의 공통 모양 대신 쓴다. */
  className?: string;
};

/** ↑↓ 1, ⇧↑↓ 10. Enter 나 초점이 나갈 때 확정하고 Esc 로 되돌린다. */
export function NumberField({
  label,
  value,
  onCommit,
  min,
  max,
  disabled,
  className = CONTROL,
}: NumberFieldProps) {
  const range = { min, max };
  const { text, setDraft, inputProps } = useDraft<number | null>({
    value,
    onCommit: (next) => next !== null && onCommit(next),
    format: (number) => (number === null ? "" : String(number)),
    parse: (draft) => parseNumber(draft, range) ?? undefined,
  });

  const onKeyDown = (event: KeyboardEvent) => {
    const step =
      { ArrowUp: 1 as const, ArrowDown: -1 as const }[event.key] ?? null;
    if (step === null || event.altKey || event.metaKey || event.ctrlKey) {
      inputProps.onKeyDown(event);
      return;
    }
    event.preventDefault();
    setDraft(
      String(
        stepNumber(text, {
          ...range,
          direction: step,
          large: event.shiftKey,
          fallback: value ?? min ?? 0,
        }),
      ),
    );
  };

  return (
    <input
      {...inputProps}
      onKeyDown={onKeyDown}
      type="text"
      inputMode="decimal"
      aria-label={label}
      disabled={disabled}
      className={className}
    />
  );
}
