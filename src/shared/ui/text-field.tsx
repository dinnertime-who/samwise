import type { ComponentProps } from "react";
import { Input } from "#kit/input";
import { useDraft } from "../lib/use-draft";

type TextFieldProps = Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "onBlur" | "onKeyDown" | "type" | "aria-label"
> & {
  label: string;
  value: string;
  /** Enter 나 초점이 나갈 때 값이 바뀌었으면 한 번 부른다. */
  onCommit: (value: string) => void;
};

export function TextField({ label, value, onCommit, ...rest }: TextFieldProps) {
  const { inputProps } = useDraft({
    value,
    onCommit,
    format: (text) => text,
    parse: (text) => text,
  });
  return (
    <Input
      {...rest}
      {...inputProps}
      type="text"
      aria-label={label}
      spellCheck={false}
    />
  );
}
