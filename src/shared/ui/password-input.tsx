import type { ComponentProps } from "react";
import { CONTROL } from "./control";

/**
 * 비밀번호 입력칸. 값을 React의 상태로 두면 DOM의 `value` 속성에 글자가 남으므로 `ref`로
 * 읽는다. 자동 완성과 맞춤법 검사를 끈다.
 */
export function PasswordInput({
  className = "",
  ...rest
}: Omit<ComponentProps<"input">, "type" | "value" | "defaultValue">) {
  return (
    <input
      {...rest}
      type="password"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      className={`${CONTROL} ${className}`}
    />
  );
}
