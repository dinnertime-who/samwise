import type { ComponentProps } from "react";
import { takenByComposition } from "../lib/composing";
import { CONTROL } from "./control";

type TextInputProps = Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "type"
> & {
  value: string;
  onChange: (value: string) => void;
};

/** 치는 대로 값을 알리는 입력칸. 확인 창의 폼에서 쓴다. */
export function TextInput({
  value,
  onChange,
  onKeyDown,
  className = "",
  ...rest
}: TextInputProps) {
  return (
    <input
      {...rest}
      type="text"
      value={value}
      spellCheck={false}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (!takenByComposition(event)) onKeyDown?.(event);
      }}
      className={`${CONTROL} ${className}`}
    />
  );
}
