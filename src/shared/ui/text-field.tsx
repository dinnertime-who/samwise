import type { ComponentProps } from "react";
import { useDraft } from "../lib/use-draft";
import { CONTROL } from "./control";

type TextFieldProps = Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "onBlur" | "onKeyDown" | "type" | "aria-label"
> & {
  label: string;
  value: string;
  /** Enter 나 초점이 나갈 때 값이 바뀌었으면 한 번 부른다. */
  onCommit: (value: string) => void;
};

export function TextField({
  label,
  value,
  onCommit,
  className = "",
  ...rest
}: TextFieldProps) {
  const { inputProps } = useDraft({
    value,
    onCommit,
    format: (text) => text,
    parse: (text) => text,
  });
  return (
    <input
      {...rest}
      {...inputProps}
      type="text"
      aria-label={label}
      spellCheck={false}
      className={`${CONTROL} ${className}`}
    />
  );
}
