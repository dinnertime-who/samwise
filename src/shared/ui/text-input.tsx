import type { ComponentProps } from "react";
import { Input } from "#kit/input";
import { InputGroupInput } from "#kit/input-group";
import { takenByComposition } from "../lib/composing";

type TextInputProps = Omit<
  ComponentProps<"input">,
  "value" | "onChange" | "type"
> & {
  value: string;
  onChange: (value: string) => void;
  /** InputGroup 안에 놓는 칸이면 테두리를 묶음이 그린다. */
  grouped?: boolean;
};

/** 치는 대로 값을 알리는 입력칸. 확인 창의 폼에서 쓴다. */
export function TextInput({
  value,
  onChange,
  onKeyDown,
  grouped = false,
  ...rest
}: TextInputProps) {
  const Box = grouped ? InputGroupInput : Input;
  return (
    <Box
      {...rest}
      type="text"
      value={value}
      spellCheck={false}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (!takenByComposition(event)) onKeyDown?.(event);
      }}
    />
  );
}
