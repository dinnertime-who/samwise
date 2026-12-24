import type { ComponentProps } from "react";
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
        // 한글을 조합하는 중의 Enter 는 폼을 보내지 않는다. WebKit 은 조합을 끝내는
        // Enter 를 keyCode 229 로만 알린다.
        const composing =
          event.nativeEvent.isComposing || event.keyCode === 229;
        if (event.key === "Enter" && composing) event.preventDefault();
        onKeyDown?.(event);
      }}
      className={`${CONTROL} ${className}`}
    />
  );
}
