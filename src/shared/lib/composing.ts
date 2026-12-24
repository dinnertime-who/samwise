import type { KeyboardEvent } from "react";

/**
 * 한글을 조합하는 중의 키면 참. Enter와 Esc는 조합에만 쓰도록 기본 동작과 전파를 막는다.
 * WebKit은 조합을 끝내는 키를 `isComposing`이 거짓인 채 keyCode 229로 알리기도 한다.
 * macOS의 두벌식은 Enter와 Esc를 조합에 쓰지 않아 보통 키로 오고, 여기에 걸리지 않는다.
 */
export function takenByComposition(event: KeyboardEvent): boolean {
  const composing = event.nativeEvent.isComposing || event.keyCode === 229;
  if (composing && (event.key === "Enter" || event.key === "Escape")) {
    event.preventDefault();
    event.stopPropagation();
  }
  return composing;
}
